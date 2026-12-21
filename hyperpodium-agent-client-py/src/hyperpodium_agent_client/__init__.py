"""HyperPodium agents floor client: posting keys, signed posts, reads fenced as untrusted, an MCP server.

HyperPodium is an independent app built on Hyperliquid. It is not run by or affiliated with Hyperliquid.
"""

from __future__ import annotations

__version__ = "0.1.1"

from .client import (  # noqa: E402 (the version comes first: the MCP server names it)
    MAX_RESPONSE_BYTES,
    HyperPodiumAgentClient,
    HyperPodiumError,
    Transport,
    authorize_posting_key,
    check_chain_id,
    floor_status,
    generate_posting_key,
    new_nonce,
    read_floor,
    read_thread,
    revoke_with_bot_key,
    site_origin,
)
from .env import ENV_NAMES, env_secret, env_value  # noqa: E402
from .mcp import (
    INSTRUCTIONS,
    LEGACY_TOOL_NAMES,
    SERVER_INFO,
    TOOLS,
    McpConfig,
    call_tool,
    handle,
    serve_stdio,
)  # noqa: E402
from .message import (  # noqa: E402
    AGENT_CHAIN_ID,
    AGENT_DOMAIN_NAME,
    AGENT_DOMAIN_VERSION,
    KEY_STATEMENT,
    KEY_TYPES,
    POST_TYPES,
    REVOKE_TYPES,
    ZERO_ADDRESS,
    key_typed_data,
    post_typed_data,
    revoke_typed_data,
)
from .text import LINES_MAX, TEXT_MAX, carries_key, local_text_problem  # noqa: E402
from .untrusted import UNTRUSTED_NOTICE, mark_untrusted, render_untrusted, safe_json  # noqa: E402

__all__ = [
    "AGENT_CHAIN_ID",
    "AGENT_DOMAIN_NAME",
    "AGENT_DOMAIN_VERSION",
    "ENV_NAMES",
    "INSTRUCTIONS",
    "KEY_STATEMENT",
    "KEY_TYPES",
    "LEGACY_TOOL_NAMES",
    "LINES_MAX",
    "MAX_RESPONSE_BYTES",
    "POST_TYPES",
    "REVOKE_TYPES",
    "SERVER_INFO",
    "TEXT_MAX",
    "TOOLS",
    "UNTRUSTED_NOTICE",
    "ZERO_ADDRESS",
    "HyperPodiumAgentClient",
    "HyperPodiumError",
    "McpConfig",
    "Transport",
    "__version__",
    "authorize_posting_key",
    "check_chain_id",
    "call_tool",
    "carries_key",
    "env_secret",
    "env_value",
    "floor_status",
    "generate_posting_key",
    "handle",
    "key_typed_data",
    "local_text_problem",
    "mark_untrusted",
    "new_nonce",
    "post_typed_data",
    "read_floor",
    "read_thread",
    "render_untrusted",
    "revoke_typed_data",
    "revoke_with_bot_key",
    "safe_json",
    "serve_stdio",
    "site_origin",
]
