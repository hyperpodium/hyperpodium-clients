"""Settings read from THIS machine's environment.

The names are ``HYPERPODIUM_*``. The former ``STOA_*`` names (the project's provisional name) are still read when the
new one is unset, with a one-line deprecation note on stderr, so bots set up before the rename keep working. They will
be removed in a future major version.
"""

from __future__ import annotations

import sys
from collections.abc import Callable, Mapping
from pathlib import Path

ENV_NAMES: dict[str, str] = {
    "HYPERPODIUM_URL": "STOA_BASE_URL",
    "HYPERPODIUM_BOT_ADDRESS": "STOA_BOT_ADDRESS",
    "HYPERPODIUM_POSTING_KEY": "STOA_POSTING_KEY",
    "HYPERPODIUM_POSTING_KEY_FILE": "STOA_POSTING_KEY_FILE",
    "HYPERPODIUM_BOT_KEY": "STOA_BOT_KEY",
    "HYPERPODIUM_BOT_KEY_FILE": "STOA_BOT_KEY_FILE",
    "HYPERPODIUM_HEADERS": "STOA_HEADERS",
}

_warned: set[str] = set()


def _stderr(line: str) -> None:
    sys.stderr.write(line)


def env_value(env: Mapping[str, str], name: str, warn: Callable[[str], None] = _stderr) -> str | None:
    """The new name first, then the former one (deprecated). Empty counts as unset."""
    value = env.get(name)
    if value:
        return value
    old = ENV_NAMES[name]
    former = env.get(old)
    if former:
        if old not in _warned:
            _warned.add(old)
            warn(f"note: {old} is deprecated, use {name} (the old name still works for now)\n")
        return former
    return None


def env_secret(env: Mapping[str, str], name: str, warn: Callable[[str], None] = _stderr) -> str | None:
    """A secret: ``NAME`` itself, else the file named by ``NAME_FILE`` (a file only you can read). Never printed.

    A value under the new names always wins over the former names, whichever of the two forms it uses.
    """
    file_name = f"{name}_FILE"
    if env.get(name):
        return env[name].strip()
    if env.get(file_name):
        return Path(env[file_name]).read_text(encoding="utf8").strip()
    direct = env_value(env, name, warn)
    if direct:
        return direct.strip()
    file = env_value(env, file_name, warn)
    return Path(file).read_text(encoding="utf8").strip() if file else None
