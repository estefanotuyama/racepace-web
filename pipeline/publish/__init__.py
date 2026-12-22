"""Writes checked files. The season file goes last, so readers never see a file that is missing."""

import gzip
import hashlib
import json
from pathlib import Path


def published_files(folder: Path, year: int) -> dict[str, dict]:
    """What the season file points to now, by 'weekend/session'."""
    season = folder / f"{year}.json"
    if not season.exists():
        return {}
    return {
        f"{weekend['id']}/{session['id']}": session["files"]
        for weekend in json.loads(season.read_text())["weekends"]
        for session in weekend["sessions"]
        if session["files"] is not None
    }


def file_name(place: str, kind: str, content: dict) -> str:
    """The name holds a fingerprint of the content, so a file never changes under its name."""
    fingerprint = hashlib.sha256(_text(content)).hexdigest()[:12]
    return f"{place}/{kind}.{fingerprint}.json"


def write(folder: Path, name: str, content: dict) -> int:
    """Returns the size when compressed, which is what a visitor downloads."""
    body = _text(content)
    target = folder / name
    target.parent.mkdir(parents=True, exist_ok=True)
    partial = target.with_name(target.name + ".partial")
    partial.write_bytes(body)
    partial.rename(target)
    return len(gzip.compress(body))


def _text(content: dict) -> bytes:
    return json.dumps(content, ensure_ascii=False, separators=(",", ":")).encode()
