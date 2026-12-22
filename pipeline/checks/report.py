from dataclasses import dataclass


@dataclass(frozen=True)
class Check:
    name: str
    problems: tuple[str, ...]
    """Empty when the check passes."""
    note: str = ""
    """What was compared, or a measurement worth reading."""

    @property
    def passed(self) -> bool:
        return not self.problems
