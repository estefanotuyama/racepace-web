"""Real files from the sources, kept in a zip. Only the network is replaced."""

import zipfile
from pathlib import Path

import httpx
import pytest

from pipeline.sources import Downloads

SOURCES = Path(__file__).parent / "sources.zip"


def _no_network(request: httpx.Request) -> httpx.Response:
    # Car positions are left out of the zip to keep it small, as if the source had none.
    if request.url.path.endswith("_tel.json"):
        return httpx.Response(httpx.codes.NOT_FOUND)
    raise AssertionError(f"A test asked the network for {request.url}")


@pytest.fixture
def downloads(tmp_path: Path) -> Downloads:
    folder = tmp_path / "sources"
    zipfile.ZipFile(SOURCES).extractall(folder)
    return Downloads(folder, httpx.Client(transport=httpx.MockTransport(_no_network)))
