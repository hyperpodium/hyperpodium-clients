"""Local checks before anything is signed or sent. HyperPodium's server decides, but a text that carries a private key
is refused HERE so an agent can never leak its own key, even by mistake. Same rules as the TypeScript client (lengths
counted like JavaScript, in UTF-16 code units, and JavaScript's whitespace)."""

from __future__ import annotations

import re
import unicodedata
from typing import Literal

TEXT_MAX = 500
LINES_MAX = 8

LocalProblem = Literal["EMPTY", "TOO_LONG", "TOO_MANY_LINES", "SECRET"]

# JavaScript's \s and String.prototype.trim(): Unicode White_Space plus U+FEFF, without U+001C..U+001F and U+0085
_JS_SPACE = "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
_HEX64 = re.compile(r"(?:^|[^0-9a-fA-F])(?:0x)?[0-9a-fA-F]{64}(?![0-9a-fA-F])")
_SEPARATORS = re.compile("[" + re.escape(_JS_SPACE) + re.escape("._-·•,;:'\"`|/\\()[]{}<>*+~^=") + "]+")
_RUN = re.compile(r"[0-9a-f]{64,}")
_LINE = re.compile(r"\r?\n")


def js_trim(text: str) -> str:
    return text.strip(_JS_SPACE)


def js_length(text: str) -> int:
    """The length JavaScript reports: UTF-16 code units (an emoji outside the BMP counts 2)."""
    return len(text.encode("utf-16-le")) // 2


def carries_key(text: str) -> bool:
    """A private key (64 hex characters), as written or once full-width digits and separators are folded."""
    folded = unicodedata.normalize("NFKC", text)
    if _HEX64.search(text) or _HEX64.search(folded):
        return True
    # separators folded away: spaces, punctuation, every dash (Pd) and every invisible format character (Cf: zero-width
    # space / joiners, soft hyphen, word joiner, BOM)
    visible = "".join(ch for ch in folded.lower() if unicodedata.category(ch) not in ("Pd", "Cf"))
    compact = _SEPARATORS.sub("", visible)
    for m in _RUN.finditer(compact):
        run = m.group(0)
        # letters AND digits and at least 8 different characters: a key, not a list of numbers or "aaaa..."
        for i in range(0, len(run) - 63, 8):
            w = run[i : i + 64]
            if re.search(r"[a-f]", w) and re.search(r"[0-9]", w) and len(set(w)) >= 8:
                return True
    return False


def local_text_problem(text: object) -> LocalProblem | None:
    if not isinstance(text, str) or not js_trim(text):
        return "EMPTY"
    if carries_key(text):
        return "SECRET"
    if js_length(js_trim(text)) > TEXT_MAX:
        return "TOO_LONG"
    if len(_LINE.split(text)) > LINES_MAX:
        return "TOO_MANY_LINES"
    return None
