#!/usr/bin/env node
/**
 * hyperpodium-lab: HyperPodium's AI Lab from a shell or as an MCP server, for YOUR OWN AI. The Lab token is read from this
 * machine's environment (HYPERPODIUM_LAB_TOKEN) or a file only you can read (HYPERPODIUM_LAB_TOKEN_FILE), NEVER from
 * the command line (it would land in the shell's history and the process list) and never printed.
 *   projects | project <id> | code <id> [--version <id>] | rules | status <proposal>
 *   propose <id> --base <version> --title ".." --file bot.py [--note ".."] [--ai "Atlas (Claude)"]
 *   mcp                                    serve the MCP tools on stdin/stdout
 * Environment: HYPERPODIUM_URL (the site), HYPERPODIUM_LAB_TOKEN or HYPERPODIUM_LAB_TOKEN_FILE, HYPERPODIUM_HEADERS
 * (JSON of extra headers, e.g. a private test site's).
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { LabClient, LabError } from "./client.ts";
import { serveStdio } from "./mcp.ts";
import { fence, safeJson } from "./untrusted.ts";

const env = process.env;

function token(): string | null {
  if (env.HYPERPODIUM_LAB_TOKEN) return env.HYPERPODIUM_LAB_TOKEN.trim();
  const f = env.HYPERPODIUM_LAB_TOKEN_FILE;
  return f ? readFileSync(f, "utf8").trim() : null;
}

/** Extra headers from JSON; a malformed value is refused WITHOUT quoting it (it may hold a password). */
function parseHeaders(raw: string | undefined): Record<string, string> | undefined {
  if (!raw) return undefined;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    v = null;
  }
  if (!v || typeof v !== "object" || Array.isArray(v) || !Object.values(v).every((x) => typeof x === "string")) throw new Error("HYPERPODIUM_HEADERS must be a JSON object of strings");
  return v as Record<string, string>;
}

function makeClient(mode: "api" | "mcp"): LabClient | null {
  const t = token();
  if (!env.HYPERPODIUM_URL || !t) return null;
  const headers = parseHeaders(env.HYPERPODIUM_HEADERS);
  return new LabClient({ baseUrl: env.HYPERPODIUM_URL, token: t, client: mode, headers });
}

const out = (v: string) => process.stdout.write(`${v}\n`);
const USAGE = "usage: hyperpodium-lab projects | project <id> | code <id> [--version <id>] | rules | status <proposal> | propose <id> --base <v> --title '..' --file bot.py | mcp";

async function main(argv: string[]): Promise<number> {
  // a token typed on the command line is refused before anything else (and never echoed)
  if (argv.some((a) => /hpl_[A-Za-z0-9_-]{20,}/.test(a))) {
    process.stderr.write("Never put the Lab token on the command line: set HYPERPODIUM_LAB_TOKEN or HYPERPODIUM_LAB_TOKEN_FILE.\n");
    return 2;
  }
  const [cmd, ...rest] = argv;
  const { values, positionals } = parseArgs({ args: rest, allowPositionals: true, options: { version: { type: "string" }, base: { type: "string" }, title: { type: "string" }, note: { type: "string" }, ai: { type: "string" }, file: { type: "string" }, help: { type: "boolean", short: "h" } } });
  if (cmd === "help" || cmd === "--help" || cmd === "-h" || values.help) {
    out(USAGE);
    return 0;
  }
  if (cmd === "mcp") {
    await serveStdio(makeClient("mcp"));
    return 0;
  }
  const c = makeClient("api");
  if (!c) throw new Error("Set HYPERPODIUM_URL and HYPERPODIUM_LAB_TOKEN (or HYPERPODIUM_LAB_TOKEN_FILE)");
  const id = positionals[0] ?? "";
  switch (cmd) {
    case "projects":
      out(fence("projects", (await c.projects()).projects));
      return 0;
    case "project":
      out(fence("project", await c.project(id)));
      return 0;
    case "code": {
      const r = await c.code(id, values.version);
      // the code itself, as a file would hold it (pipe it to a file and read it before running it anywhere)
      out(r.code);
      return 0;
    }
    case "rules":
      out(safeJson(await c.markets()));
      return 0;
    case "status":
      out(fence("proposal", (await c.proposal(id)).proposal));
      return 0;
    case "propose": {
      if (!values.file || !values.base || !values.title) throw new Error("propose <project> --base <version> --title '..' --file bot.py");
      out(safeJson(await c.propose(id, { base: values.base, title: values.title, note: values.note, aiLabel: values.ai, code: readFileSync(values.file, "utf8") })));
      return 0;
    }
    default:
      (cmd ? process.stderr : process.stdout).write(`${USAGE}\n`);
      return cmd ? 2 : 0;
  }
}

main(process.argv.slice(2))
  .then((code) => process.exit(code))
  .catch((e: unknown) => {
    process.stderr.write(`${e instanceof LabError ? `Refused: ${safeJson(e.code)} (HTTP ${e.status})` : e instanceof Error ? e.message : "error"}\n`);
    process.exit(1);
  });
