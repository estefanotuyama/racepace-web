"""Turns flag changes into intervals that follow each other without holes."""

from itertools import pairwise

from ..sources import SourceSession


def intervals(source: SourceSession) -> list[dict]:
    begin, end = source.started_ms, source.ended_ms
    changes = {at for at, _ in source.track_states}
    stops = {at for stoppage in source.stoppages for at in stoppage}
    edges = sorted({begin, end} | {at for at in changes | stops if begin < at < end})

    found: list[dict] = []
    for start, stop in pairwise(edges):
        state = _state_at(source, start)
        if found and found[-1]["state"] == state:
            found[-1]["endMs"] = stop
        else:
            found.append({"state": state, "startMs": start, "endMs": stop})
    return found


def _state_at(source: SourceSession, at: int) -> str:
    # The feed says "clear" as soon as the track is clean, long before the session restarts.
    if any(stopped <= at < resumed for stopped, resumed in source.stoppages):
        return "red"
    return next(
        (state for changed, state in reversed(source.track_states) if changed <= at), "green"
    )


def states_during(timeline: list[dict], start_ms: int | None, end_ms: int | None) -> list | None:
    if start_ms is None or end_ms is None:
        return None
    seen = [i["state"] for i in timeline if i["startMs"] < end_ms and i["endMs"] > start_ms]
    return list(dict.fromkeys(seen)) or None
