"""Shared test helpers: a local HTTP server standing in for HyperPodium (127.0.0.1 only, never a real site)."""

from __future__ import annotations

import json
import threading
from collections.abc import Callable, Iterator
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

import pytest

Route = Callable[[str, str, bytes], tuple[int, Any]]


class FakeSite:
    def __init__(self) -> None:
        self.seen: list[dict[str, Any]] = []
        self.route: Route = lambda method, path, body: (404, {"error": "NOT_FOUND"})
        site = self

        class Handler(BaseHTTPRequestHandler):
            def _answer(self) -> None:
                length = int(self.headers.get("Content-Length") or 0)
                body = self.rfile.read(length) if length else b""
                site.seen.append(
                    {"method": self.command, "path": self.path, "body": body, "headers": dict(self.headers)}
                )
                status, payload = site.route(self.command, self.path, body)
                if status in (301, 302, 307, 308):
                    self.send_response(status)
                    self.send_header("Location", str(payload))
                    self.end_headers()
                    return
                raw = json.dumps(payload).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)

            do_GET = _answer  # noqa: N815
            do_POST = _answer  # noqa: N815

            def log_message(self, *args: Any) -> None:  # quiet
                return

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()


@pytest.fixture
def site() -> Iterator[FakeSite]:
    s = FakeSite()
    try:
        yield s
    finally:
        s.close()
