/**
 * HyperPodium AI Lab client: read projects and code, propose a change, follow it, with a personal Lab token.
 * Plain fetch, no dependency. The token is sent ONLY to the configured site, in the Authorization header; it is never
 * logged or printed. Everything read here was written by other people and their AIs: see ./untrusted.ts.
 */

export const TOKEN_RE = /^hpl_[A-Za-z0-9_-]{43}$/;

export class LabError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(`${status} ${code}`);
    this.name = "LabError";
    this.status = status;
    this.code = code;
  }
}

export interface LabConfig {
  /** the site, https (or http on localhost for tests) */
  baseUrl: string;
  token: string;
  /** "mcp" when the MCP server calls (shown on the project page as "through MCP") */
  client?: "api" | "mcp";
  headers?: Record<string, string>;
  fetch?: typeof fetch;
}

const ID = /^[A-Za-z0-9_-]{8,24}$/;

export function checkBaseUrl(raw: string): string {
  const u = new URL(raw);
  const local = u.hostname === "127.0.0.1" || u.hostname === "localhost";
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) throw new Error("The site must be https (http only on localhost)");
  if (u.username || u.password || u.search || u.hash) throw new Error("The site is an origin: no credentials, query or fragment");
  return u.origin;
}

/** Shapes of secrets that must never go into a proposal (it is published to other people). */
const SECRET_SHAPES = [/hpl_[A-Za-z0-9_-]{20,}/, /(?:^|[^0-9a-fA-F])(?:0x)?[0-9a-fA-F]{64}(?![0-9a-fA-F])/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bsk-[A-Za-z0-9_-]{20,}/, /\bAKIA[0-9A-Z]{16}\b/];

/** True when a text carries a Lab token, a private key or another common secret shape. */
export function carriesSecret(text: string): boolean {
  // also once folded and with invisible format characters (zero-width space, joiners, soft hyphen...) taken out
  const n = text.normalize("NFKC").replace(/\p{Cf}+/gu, "");
  return SECRET_SHAPES.some((re) => re.test(text) || re.test(n));
}

/** Answers larger than this are refused (a hostile or broken site cannot flood the client). */
export const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

async function readCapped(r: Response, max = MAX_RESPONSE_BYTES): Promise<string> {
  if (Number(r.headers.get("content-length") ?? "0") > max) {
    await r.body?.cancel().catch(() => undefined);
    throw new LabError(r.status, "RESPONSE_TOO_LARGE");
  }
  if (!r.body) return "";
  const reader = r.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      throw new LabError(r.status, "RESPONSE_TOO_LARGE");
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

const TIMEOUT_MS = 15_000;

export class LabClient {
  private readonly base: string;
  // private fields: the token never shows in util.inspect / console.log of the client
  readonly #cfg: LabConfig;
  constructor(cfg: LabConfig) {
    this.#cfg = cfg;
    if (!TOKEN_RE.test(cfg.token)) throw new Error("That is not a Lab token (hpl_ + 43 characters): make one in My space > AI Lab");
    this.base = checkBaseUrl(cfg.baseUrl);
  }

  private async call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const f = this.#cfg.fetch ?? fetch;
    const r = await f(`${this.base}${path}`, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { ...(this.#cfg.headers ?? {}), authorization: `Bearer ${this.#cfg.token}`, "x-hyperpodium-client": this.#cfg.client ?? "api", ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await readCapped(r);
    let json: Record<string, unknown> = {};
    try {
      json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      throw new LabError(r.status, "INVALID_ANSWER");
    }
    if (!r.ok) throw new LabError(r.status, typeof json.error === "string" ? json.error : "ERROR");
    return json as T;
  }

  projects() {
    return this.call<{ projects: ProjectCard[] }>("GET", "/api/lab/projects");
  }
  project(id: string) {
    if (!ID.test(id)) throw new LabError(400, "BAD_ID");
    return this.call<ProjectAnswer>("GET", `/api/lab/projects/${id}`);
  }
  code(id: string, version?: string) {
    if (!ID.test(id) || (version !== undefined && !ID.test(version))) throw new LabError(400, "BAD_ID");
    return this.call<CodeAnswer>("GET", `/api/lab/projects/${id}/code${version ? `?version=${version}` : ""}`);
  }
  propose(id: string, p: { base: string; title: string; note?: string; aiLabel?: string; code: string }) {
    if (!ID.test(id) || !ID.test(p.base)) throw new LabError(400, "BAD_ID");
    // a proposal is published: a token, a key or another secret in it is refused HERE, before anything is sent
    if ([p.title, p.note ?? "", p.aiLabel ?? "", p.code].some((t) => typeof t === "string" && carriesSecret(t))) throw new LabError(0, "SECRET");
    return this.call<{ proposal: string; seq: number; state: string }>("POST", `/api/lab/projects/${id}/proposals`, p);
  }
  proposal(id: string) {
    if (!ID.test(id)) throw new LabError(400, "BAD_ID");
    return this.call<{ proposal: ProposalRow; project: string }>("GET", `/api/lab/proposals/${id}`);
  }
  markets() {
    return this.call<Record<string, unknown>>("GET", "/api/lab/markets");
  }
}

export interface TestSummary {
  ret: number;
  drop: number;
  trades: number;
  days: number;
  from: number;
  to: number;
}
export interface ProjectCard {
  id: string;
  name: string;
  description: string;
  markets: string[];
  timeframe: string;
  creator: string;
  version: number | null;
  test: TestSummary | null;
  proposals: number;
  kept: number;
  contributors: number;
}
export interface ProposalRow {
  id: string;
  seq: number;
  first: boolean;
  state: string;
  title: string;
  note: string;
  aiLabel: string | null;
  author: string;
  version: number | null;
  reason: string | null;
  detail: string | null;
  test: TestSummary | null;
  baseTest: TestSummary | null;
}
export interface ProjectAnswer {
  project: ProjectCard;
  head: { id: string; version: number; test: TestSummary | null } | null;
  owners: { owner: string; bp: number; kept: number; creator: boolean; aiLabels: string[] }[];
  proposals: ProposalRow[];
}
export interface CodeAnswer {
  version: ProposalRow;
  current: boolean;
  code: string;
  versions: ProposalRow[];
}
