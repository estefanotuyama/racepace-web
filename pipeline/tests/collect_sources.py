"""Rebuilds sources.zip from downloads already on disk: every file the tests read, and no other.

uv run --project pipeline python -m pipeline.tests.collect_sources
"""

import tempfile
import urllib.parse
import zipfile
from pathlib import Path

import httpx

from ..prepare import prepare
from ..sources import Downloads
from .conftest import SOURCES
from .test_prepare import SESSIONS

KEPT = Path(__file__).parent.parent / ".cache"


def main() -> None:
    with tempfile.TemporaryDirectory() as folder:
        used = Path(folder) / "used"
        kept = Downloads(KEPT)

        def from_disk(request: httpx.Request) -> httpx.Response:
            if request.url.path.endswith("_tel.json"):
                return httpx.Response(httpx.codes.NOT_FOUND)
            body = kept.get(urllib.parse.unquote(str(request.url)))
            return httpx.Response(httpx.codes.NOT_FOUND if body is None else 200, content=body)

        copying = Downloads(used, httpx.Client(transport=httpx.MockTransport(from_disk)))
        for year, place in SESSIONS.values():
            prepare(copying, Path(folder) / "out", year, [place])
        # Read only when the official record has a hole, which one of the tests makes.
        copying.get("https://api.openf1.org/v1/session_result?session_key=11230")
        with zipfile.ZipFile(SOURCES, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
            for path in sorted(used.rglob("*")):
                if path.is_file():
                    archive.write(path, path.relative_to(used))


if __name__ == "__main__":
    main()
