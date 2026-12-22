"""Fetches files once and keeps them on disk. Delete the folder to fetch them again."""

import time
import urllib.parse
from dataclasses import dataclass, field
from pathlib import Path
from threading import Lock

import httpx

TIMEOUT_S = 30
DOWNLOADS_AT_ONCE = 16
PAUSE_S = {"api.jolpi.ca": 0.3, "api.openf1.org": 0.4}
"""These services ask for a pace, and say how long to wait when we go over it."""


@dataclass(frozen=True)
class Downloads:
    folder: Path
    web: httpx.Client = field(default_factory=lambda: httpx.Client(timeout=TIMEOUT_S))
    turn: Lock = field(default_factory=Lock)

    def get(self, url: str) -> bytes | None:
        """The file, or None when the source does not have it."""
        kept = self.folder / urllib.parse.quote(url.removeprefix("https://"), safe="/ ")
        if kept.exists():
            return kept.read_bytes()
        answer = self._ask(url)
        if answer.status_code == httpx.codes.NOT_FOUND:
            return None
        answer.raise_for_status()
        kept.parent.mkdir(parents=True, exist_ok=True)
        partial = kept.with_name(kept.name + ".partial")
        partial.write_bytes(answer.content)
        partial.rename(kept)
        return answer.content

    def _ask(self, url: str) -> httpx.Response:
        pause = PAUSE_S.get(httpx.URL(url).host)
        if pause is None:
            return self.web.get(url)
        with self.turn:
            time.sleep(pause)
            answer = self.web.get(url)
            while answer.status_code == httpx.codes.TOO_MANY_REQUESTS:
                time.sleep(int(answer.headers["Retry-After"]) + 1)
                answer = self.web.get(url)
            return answer

    def require(self, url: str) -> bytes:
        body = self.get(url)
        if body is None:
            raise LookupError(f"The source has no {url}")
        return body
