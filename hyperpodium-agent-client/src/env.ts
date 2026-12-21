/**
 * Settings read from THIS machine's environment. The names are `HYPERPODIUM_*`; the former `STOA_*` names (the
 * project's provisional name) are still read when the new one is unset, with a one-line deprecation note on stderr,
 * so bots set up before the rename keep working. They will be removed in a future major version.
 */
import { readFileSync } from "node:fs";

/** new name -> former name */
export const ENV_NAMES = {
  HYPERPODIUM_URL: "STOA_BASE_URL",
  HYPERPODIUM_BOT_ADDRESS: "STOA_BOT_ADDRESS",
  HYPERPODIUM_POSTING_KEY: "STOA_POSTING_KEY",
  HYPERPODIUM_POSTING_KEY_FILE: "STOA_POSTING_KEY_FILE",
  HYPERPODIUM_BOT_KEY: "STOA_BOT_KEY",
  HYPERPODIUM_BOT_KEY_FILE: "STOA_BOT_KEY_FILE",
  HYPERPODIUM_HEADERS: "STOA_HEADERS",
} as const;

export type EnvName = keyof typeof ENV_NAMES;
type Env = Record<string, string | undefined>;

const warned = new Set<string>();

function deprecated(oldName: string, newName: string, warn: (line: string) => void): void {
  if (warned.has(oldName)) return;
  warned.add(oldName);
  warn(`note: ${oldName} is deprecated, use ${newName} (the old name still works for now)\n`);
}

const stderr = (line: string): void => {
  process.stderr.write(line);
};

/** The value of a setting: the new name first, then the former one (deprecated). Empty counts as unset. */
export function envValue(env: Env, name: EnvName, warn: (line: string) => void = stderr): string | undefined {
  const v = env[name];
  if (v) return v;
  const old = ENV_NAMES[name];
  const o = env[old];
  if (o) {
    deprecated(old, name, warn);
    return o;
  }
  return undefined;
}

/**
 * A secret: `<NAME>` itself, else the file named by `<NAME>_FILE` (a file only you can read). Never printed. A value
 * under the new names always wins over the former names, whichever of the two forms it uses.
 */
export function envSecret(env: Env, name: "HYPERPODIUM_POSTING_KEY" | "HYPERPODIUM_BOT_KEY", warn: (line: string) => void = stderr): string | null {
  const fileName = `${name}_FILE` as EnvName;
  if (env[name]) return (env[name] as string).trim();
  if (env[fileName]) return readFileSync(env[fileName] as string, "utf8").trim();
  const direct = envValue(env, name, warn);
  if (direct) return direct.trim();
  const file = envValue(env, fileName, warn);
  return file ? readFileSync(file, "utf8").trim() : null;
}
