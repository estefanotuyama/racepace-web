import json
from itertools import islice

import jsonschema_rs

from ..pack import FORMATS
from .report import Check


def check_format(name: str, content: dict) -> Check:
    """Compares a file with the definition the website reads."""
    schema = json.loads((FORMATS / f"{name}.json").read_text())
    errors = jsonschema_rs.validator_for(schema).iter_errors(content)
    problems = tuple(f"{list(e.instance_path)}: {e.message[:200]}" for e in islice(errors, 5))
    return Check(f"{name} matches its format", problems)
