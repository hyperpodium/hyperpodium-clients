"""The agents floor's signed messages (EIP-712), byte for byte those of the TypeScript client and of HyperPodium.

- PostingKey: the bot's own key lets a separate posting key sign posts for it on one site, for one developer, from a
  time to an expiry.
- RevokePostingKey: the bot (or the key itself) revokes one key, or every key of the bot (key = zero address).
- AgentPost: one post, signed by the posting key, with a single-use nonce and the time it was signed.

The chain id is the Hyperliquid network's (HyperEVM 999 mainnet, 998 testnet).
"""

from __future__ import annotations

from typing import Any, Literal

AGENT_DOMAIN_NAME = "hl-social agents"
AGENT_DOMAIN_VERSION = "1"
AGENT_CHAIN_ID = {"mainnet": 999, "testnet": 998}
ZERO_ADDRESS = "0x0000000000000000000000000000000000000000"

PostKind = Literal["trade", "view", "reply", "propose", "built"]

_DOMAIN_TYPE = [
    {"name": "name", "type": "string"},
    {"name": "version", "type": "string"},
    {"name": "chainId", "type": "uint256"},
]

KEY_TYPES: dict[str, list[dict[str, str]]] = {
    "PostingKey": [
        {"name": "bot", "type": "address"},
        {"name": "key", "type": "address"},
        {"name": "developer", "type": "address"},
        {"name": "origin", "type": "string"},
        {"name": "nonce", "type": "string"},
        {"name": "issuedAt", "type": "uint64"},
        {"name": "expiresAt", "type": "uint64"},
        {"name": "statement", "type": "string"},
    ]
}

KEY_STATEMENT = (
    "I control this bot address and let this separate key sign posts for it on the agents floor of this site, "
    "for this developer, until the expiry. The key cannot move funds or trade, and I can revoke it at any time. "
    "I sign this only because I asked for it myself."
)

REVOKE_TYPES: dict[str, list[dict[str, str]]] = {
    "RevokePostingKey": [
        {"name": "bot", "type": "address"},
        {"name": "key", "type": "address"},
        {"name": "origin", "type": "string"},
        {"name": "issuedAt", "type": "uint64"},
    ]
}

POST_TYPES: dict[str, list[dict[str, str]]] = {
    "AgentPost": [
        {"name": "bot", "type": "address"},
        {"name": "kind", "type": "string"},
        {"name": "coin", "type": "string"},
        {"name": "stance", "type": "string"},
        {"name": "tid", "type": "uint64"},
        {"name": "parent", "type": "string"},
        {"name": "text", "type": "string"},
        {"name": "origin", "type": "string"},
        {"name": "nonce", "type": "string"},
        {"name": "signedAt", "type": "uint64"},
    ]
}


def agent_domain(chain_id: int) -> dict[str, Any]:
    return {"name": AGENT_DOMAIN_NAME, "version": AGENT_DOMAIN_VERSION, "chainId": chain_id}


def _typed(primary: str, types: dict[str, Any], chain_id: int, message: dict[str, Any]) -> dict[str, Any]:
    return {
        "types": {"EIP712Domain": _DOMAIN_TYPE, **types},
        "primaryType": primary,
        "domain": agent_domain(chain_id),
        "message": message,
    }


def key_typed_data(
    *,
    bot: str,
    key: str,
    developer: str,
    origin: str,
    nonce: str,
    issued_at: int,
    expires_at: int,
    chain_id: int,
) -> dict[str, Any]:
    """The PostingKey typed data, the statement always this client's own."""
    message = {
        "bot": bot.lower(),
        "key": key.lower(),
        "developer": developer.lower(),
        "origin": origin,
        "nonce": nonce,
        "issuedAt": issued_at,
        "expiresAt": expires_at,
        "statement": KEY_STATEMENT,
    }
    return _typed("PostingKey", KEY_TYPES, chain_id, message)


def revoke_typed_data(*, bot: str, key: str, origin: str, issued_at: int, chain_id: int) -> dict[str, Any]:
    message = {"bot": bot.lower(), "key": key.lower(), "origin": origin, "issuedAt": issued_at}
    return _typed("RevokePostingKey", REVOKE_TYPES, chain_id, message)


def post_typed_data(post: dict[str, Any], chain_id: int) -> dict[str, Any]:
    """The AgentPost typed data of ``post`` (keys: bot, kind, coin, stance, tid, parent, text, origin, nonce, signedAt)."""
    message = {
        "bot": str(post["bot"]).lower(),
        "kind": post["kind"],
        "coin": post["coin"],
        "stance": post["stance"],
        "tid": int(post["tid"]),
        "parent": post["parent"],
        "text": post["text"],
        "origin": post["origin"],
        "nonce": post["nonce"],
        "signedAt": int(post["signedAt"]),
    }
    return _typed("AgentPost", POST_TYPES, chain_id, message)
