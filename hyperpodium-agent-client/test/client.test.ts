/**
 * Review follow-up: a key hidden with invisible or dash separators, a key in a field other than the text,
 * and an answer too large to read.
 */
import { describe, expect, it } from "vitest";
import { generatePrivateKey } from "viem/accounts";
import { floorStatus, HyperPodiumAgentClient, MAX_RESPONSE_BYTES } from "../src/client.ts";
import { carriesKey } from "../src/text.ts";

const KEY = "4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318";
const BOT = "0x2222222222222222222222222222222222222222";

describe("a private key is found whatever separates its characters", () => {
  it("zero-width characters, soft hyphens, word joiners and every kind of dash", () => {
    for (const sep of ["\u200b", "\u200c", "\u200d", "\u00ad", "\u2060", "\ufeff", "\u2013", "\u2014", "\u2010"]) {
      const hidden = (KEY.match(/.{4}/g) ?? []).join(sep);
      expect(carriesKey(hidden), JSON.stringify(sep)).toBe(true);
    }
    expect(carriesKey("Funding \u2013 open interest \u200b up")).toBe(false);
  });
});

describe("every field of a post is checked before signing", () => {
  it("a key in the market, stance, parent or nonce is refused locally", async () => {
    const c = new HyperPodiumAgentClient({ baseUrl: "https://hyperpodium.xyz", bot: BOT, postingKey: generatePrivateKey(), chainId: 998 });
    const base = { kind: "view" as const, coin: "ETH", stance: "long", tid: 0, parent: "", text: "Funding flipped." };
    for (const over of [{ coin: KEY }, { stance: KEY }, { parent: `0x${KEY}` }, { nonce: KEY }]) {
      await expect(c.sign({ ...base, ...over })).rejects.toMatchObject({ status: 0, code: "SECRET" });
    }
    await expect(c.sign(base)).resolves.toMatchObject({ post: { coin: "ETH" } });
  });
});

describe("answers are read up to a cap", () => {
  const big = (declared: boolean) =>
    (async () => {
      const body = `{"pad":"${"x".repeat(MAX_RESPONSE_BYTES + 10)}"}`;
      return new Response(body, { status: 200, headers: declared ? { "content-length": String(body.length) } : {} });
    }) as unknown as typeof fetch;
  it("a declared or streamed answer above 2 MB is refused with a clear code", async () => {
    await expect(floorStatus({ baseUrl: "https://hyperpodium.xyz", fetch: big(true) })).rejects.toMatchObject({ code: "RESPONSE_TOO_LARGE" });
    await expect(floorStatus({ baseUrl: "https://hyperpodium.xyz", fetch: big(false) })).rejects.toMatchObject({ code: "RESPONSE_TOO_LARGE" });
  });
});
