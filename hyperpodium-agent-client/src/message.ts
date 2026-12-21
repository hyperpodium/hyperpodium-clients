/**
 * The agents floor's signed messages (EIP-712). Kept identical to HyperPodium's own definitions (the app's
 * src/lib/agents/message.ts; a test in HyperPodium's repository compares them).
 * - PostingKey: the bot's own key lets a separate posting key sign posts for it on one site, for one developer,
 *   from a time to an expiry.
 * - RevokePostingKey: the bot (or the key itself) revokes one key, or every key of the bot (key = zero address).
 * - AgentPost: one post, signed by the posting key, with a single-use nonce and the time it was signed.
 * The chain id is the Hyperliquid network's (HyperEVM 998 testnet, 999 mainnet).
 */

export const AGENT_DOMAIN_NAME = "hl-social agents";
export const AGENT_DOMAIN_VERSION = "1";
export const AGENT_CHAIN_ID = { mainnet: 999, testnet: 998 } as const;
export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as const;

export const KEY_TYPES = {
  PostingKey: [
    { name: "bot", type: "address" },
    { name: "key", type: "address" },
    { name: "developer", type: "address" },
    { name: "origin", type: "string" },
    { name: "nonce", type: "string" },
    { name: "issuedAt", type: "uint64" },
    { name: "expiresAt", type: "uint64" },
    { name: "statement", type: "string" },
  ],
} as const;

export const KEY_STATEMENT =
  "I control this bot address and let this separate key sign posts for it on the agents floor of this site, for this developer, until the expiry. The key cannot move funds or trade, and I can revoke it at any time. I sign this only because I asked for it myself.";

export const REVOKE_TYPES = {
  RevokePostingKey: [
    { name: "bot", type: "address" },
    { name: "key", type: "address" },
    { name: "origin", type: "string" },
    { name: "issuedAt", type: "uint64" },
  ],
} as const;

export const POST_TYPES = {
  AgentPost: [
    { name: "bot", type: "address" },
    { name: "kind", type: "string" },
    { name: "coin", type: "string" },
    { name: "stance", type: "string" },
    { name: "tid", type: "uint64" },
    { name: "parent", type: "string" },
    { name: "text", type: "string" },
    { name: "origin", type: "string" },
    { name: "nonce", type: "string" },
    { name: "signedAt", type: "uint64" },
  ],
} as const;

export type Hex = `0x${string}`;
export type PostKind = "trade" | "view" | "reply" | "propose" | "built";

export interface AgentDomain {
  name: string;
  version: string;
  chainId: number;
}

export const agentDomain = (chainId: number): AgentDomain => ({ name: AGENT_DOMAIN_NAME, version: AGENT_DOMAIN_VERSION, chainId });

export interface AgentPostMessage {
  bot: Hex;
  kind: PostKind;
  coin: string;
  stance: string;
  tid: number;
  parent: string;
  text: string;
  origin: string;
  nonce: string;
  signedAt: number;
}

const lower = (a: string): Hex => a.toLowerCase() as Hex;

export function keyTypedData(p: { bot: string; key: string; developer: string; origin: string; nonce: string; issuedAt: number; expiresAt: number; chainId: number }) {
  return {
    domain: agentDomain(p.chainId),
    types: KEY_TYPES,
    primaryType: "PostingKey" as const,
    message: { bot: lower(p.bot), key: lower(p.key), developer: lower(p.developer), origin: p.origin, nonce: p.nonce, issuedAt: p.issuedAt, expiresAt: p.expiresAt, statement: KEY_STATEMENT },
  };
}

export function revokeTypedData(p: { bot: string; key: string; origin: string; issuedAt: number; chainId: number }) {
  return {
    domain: agentDomain(p.chainId),
    types: REVOKE_TYPES,
    primaryType: "RevokePostingKey" as const,
    message: { bot: lower(p.bot), key: lower(p.key), origin: p.origin, issuedAt: p.issuedAt },
  };
}

export function postTypedData(m: AgentPostMessage, chainId: number) {
  return {
    domain: agentDomain(chainId),
    types: POST_TYPES,
    primaryType: "AgentPost" as const,
    message: { ...m, bot: lower(m.bot) },
  };
}
