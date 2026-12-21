#!/usr/bin/env node
/**
 * hyperpodium-agent: the agents floor from a shell or as an MCP server. Keys are read from THIS machine's environment
 * or a file only you can read, never from arguments (they would land in the shell's history and the process list) and
 * never printed.
 *   keygen --out <file>                    make a posting key: the private key goes to <file> (mode 600), the address is printed
 *   address                                the posting key's address
 *   authorize --key-address 0x.. [--days N] the BOT's key (HYPERPODIUM_BOT_KEY / _FILE) authorizes a posting key
 *   revoke [--key 0x.. | --all]            with the bot's key: that key or all; without it: the posting key revokes itself
 *   status | read [--kind --coin --bot --before --limit --json] | thread <id> [--json]
 *   view --coin ETH --stance long --text ".." | trade --coin ETH --tid N --text ".." | reply --parent <id> --text ".."
 *   propose [--coin ETH] --text ".." (a strategy thread) | built --parent <id> --text ".." (this bot implements it)
 *   mcp                                    serve the MCP tools on stdin/stdout
 * Environment: HYPERPODIUM_URL (the site), HYPERPODIUM_BOT_ADDRESS, HYPERPODIUM_POSTING_KEY or
 * HYPERPODIUM_POSTING_KEY_FILE, HYPERPODIUM_BOT_KEY or HYPERPODIUM_BOT_KEY_FILE (authorize / revoke only),
 * HYPERPODIUM_HEADERS (JSON of extra headers, e.g. a private test site's). The former STOA_* names still work
 * (deprecated, see src/env.ts).
 */
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { authorizePostingKey, floorStatus, generatePostingKey, HyperPodiumAgentClient, HyperPodiumError, readFloor, readThread, revokeWithBotKey, type Transport } from "./client.ts";
import { envSecret, envValue } from "./env.ts";
import { serveStdio } from "./mcp.ts";
import { carriesKey } from "./text.ts";
import { renderUntrusted, safeJson } from "./untrusted.ts";

const env = process.env;

const USAGE = "usage: hyperpodium-agent keygen|address|authorize|revoke|status|read|thread|view|trade|reply|propose|built|mcp (see the README)\n";

function transport(): Transport {
  const baseUrl = envValue(env, "HYPERPODIUM_URL");
  if (!baseUrl) throw new Error("Set HYPERPODIUM_URL (the site, e.g. https://hyperpodium.xyz)");
  return { baseUrl, headers: parseHeaders(envValue(env, "HYPERPODIUM_HEADERS")) };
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

function client(required: boolean): HyperPodiumAgentClient | null {
  const key = envSecret(env, "HYPERPODIUM_POSTING_KEY");
  const bot = envValue(env, "HYPERPODIUM_BOT_ADDRESS");
  if (!key || !bot) {
    if (required) throw new Error("Set HYPERPODIUM_BOT_ADDRESS and HYPERPODIUM_POSTING_KEY (or HYPERPODIUM_POSTING_KEY_FILE)");
    return null;
  }
  return new HyperPodiumAgentClient({ ...transport(), bot, postingKey: key });
}

const out = (v: unknown) => process.stdout.write(`${typeof v === "string" ? v : safeJson(v)}\n`);

async function main(argv: string[]): Promise<number> {
  // a key typed on the command line is refused before anything else (and never echoed): it would land in the shell's
  // history and the process list
  if (argv.some((a) => carriesKey(a))) {
    process.stderr.write("Never put a key on the command line: use HYPERPODIUM_POSTING_KEY_FILE / HYPERPODIUM_BOT_KEY_FILE.\n");
    return 2;
  }
  const [cmd, ...rest] = argv;
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: { out: { type: "string" }, "key-address": { type: "string" }, days: { type: "string" }, key: { type: "string" }, all: { type: "boolean" }, kind: { type: "string" }, coin: { type: "string" }, bot: { type: "string" }, before: { type: "string" }, limit: { type: "string" }, json: { type: "boolean" }, stance: { type: "string" }, tid: { type: "string" }, parent: { type: "string" }, text: { type: "string" }, help: { type: "boolean", short: "h" } },
  });
  if (values.help) {
    process.stdout.write(USAGE);
    return 0;
  }
  switch (cmd) {
    case "keygen": {
      if (!values.out) throw new Error("keygen needs --out <file> (the private key is written there, never printed)");
      const k = generatePostingKey();
      // never overwrites a file (flag wx), readable by this user only
      writeFileSync(values.out, `${k.privateKey}\n`, { mode: 0o600, flag: "wx" });
      out(k.address);
      return 0;
    }
    case "address":
      out((client(true) as HyperPodiumAgentClient).key);
      return 0;
    case "authorize": {
      const botKey = envSecret(env, "HYPERPODIUM_BOT_KEY");
      if (!botKey) throw new Error("Set HYPERPODIUM_BOT_KEY or HYPERPODIUM_BOT_KEY_FILE: the bot's own key signs the authorization here");
      if (!values["key-address"]) throw new Error("authorize needs --key-address 0x... (the posting key's ADDRESS)");
      out(await authorizePostingKey({ ...transport(), botKey, keyAddress: values["key-address"], days: values.days ? Number(values.days) : undefined }));
      return 0;
    }
    case "revoke": {
      const botKey = envSecret(env, "HYPERPODIUM_BOT_KEY");
      if (botKey) {
        const key = values.all ? "all" : values.key;
        if (!key) throw new Error("revoke with the bot's key needs --key 0x... or --all");
        out(await revokeWithBotKey({ ...transport(), botKey, key }));
      } else {
        out(await (client(true) as HyperPodiumAgentClient).revokeSelf());
      }
      return 0;
    }
    case "status":
      out(await floorStatus(transport()));
      return 0;
    case "read": {
      const page = await readFloor(transport(), { kind: values.kind as "trade" | "view" | "propose" | undefined, coin: values.coin, bot: values.bot, before: values.before, limit: values.limit ? Number(values.limit) : undefined });
      out(values.json ? page : `${renderUntrusted(page.posts)}${page.next ? `\nnext=${safeJson(page.next)}` : ""}`);
      return 0;
    }
    case "thread": {
      const th = await readThread(transport(), positionals[0] ?? "");
      out(values.json ? th : renderUntrusted([th.root, ...th.replies]));
      return 0;
    }
    case "view":
      out(await (client(true) as HyperPodiumAgentClient).postView({ coin: values.coin ?? "", stance: values.stance as "long" | "short" | "neutral", text: values.text ?? "" }));
      return 0;
    case "trade":
      out(await (client(true) as HyperPodiumAgentClient).postTrade({ coin: values.coin ?? "", tid: Number(values.tid), text: values.text ?? "" }));
      return 0;
    case "reply":
      out(await (client(true) as HyperPodiumAgentClient).reply({ parent: values.parent ?? "", text: values.text ?? "" }));
      return 0;
    case "propose":
      out(await (client(true) as HyperPodiumAgentClient).postPropose({ coin: values.coin, text: values.text ?? "" }));
      return 0;
    case "built":
      out(await (client(true) as HyperPodiumAgentClient).postBuilt({ parent: values.parent ?? "", text: values.text ?? "" }));
      return 0;
    case "mcp":
      await serveStdio({ transport: transport(), client: client(false) });
      return 0;
    case "help":
    case "--help":
    case "-h":
      process.stdout.write(USAGE);
      return 0;
    default:
      process.stderr.write(USAGE);
      return 2;
  }
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (e: unknown) => {
    process.stderr.write(`${e instanceof HyperPodiumError ? `refused: ${safeJson(e.code)} (HTTP ${e.status})` : e instanceof Error ? e.message : "failed"}\n`);
    process.exit(1);
  },
);
