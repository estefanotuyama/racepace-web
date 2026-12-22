"""The format version, read from the exported definition so it is written down once."""

import json
from pathlib import Path

FORMATS = Path(__file__).parent.parent / "formats"
FORMAT_VERSION: int = json.loads((FORMATS / "season.json").read_text())["properties"][
    "formatVersion"
]["const"]
