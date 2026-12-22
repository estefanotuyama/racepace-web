"""Field types shared by the sources. Values are checked here, once, as they arrive."""

from typing import Annotated

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict


class Source(BaseModel):
    """Sources add fields without notice. We read the ones we name and ignore the rest."""

    model_config = ConfigDict(extra="ignore", frozen=True)


def _to_ms(seconds: float) -> int:
    return round(seconds * 1000)


def _clock_to_ms(text: str) -> int:
    minutes, _, seconds = text.rpartition(":")
    return round((int(minutes or 0) * 60 + float(seconds)) * 1000)


Seconds = Annotated[float, AfterValidator(_to_ms)]
"""Seconds in the source, whole milliseconds after reading."""

MinutesSeconds = Annotated[int | None, BeforeValidator(lambda t: _clock_to_ms(t) if t else None)]
"""'1:23.456' in the source, whole milliseconds after reading. Blank means there is none."""

PlaceOrNone = Annotated[int | None, BeforeValidator(lambda p: p if isinstance(p, int) else None)]
"""Whoever has no place has nothing here, or a word: 'RT' in qualifying in Singapore 2026."""
