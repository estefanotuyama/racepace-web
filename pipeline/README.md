# Pipeline

Prepares sessions as files for the site. It fetches, packs, checks against the official result, and publishes only when every check passes.

```bash
uv run --project pipeline python -m pipeline 2026 abu-dhabi/race mexico-city/race
```

Run it from the root of the repository. Files land in `pipeline/out/`. Downloads are kept in `pipeline/.cache/`: delete that folder to fetch again, because results can change months after a race.

| Source | What we take | Licence |
|---|---|---|
| [TracingInsights](https://github.com/TracingInsights) | Laps, race control, car positions | Apache 2.0 |
| [Jolpica](https://github.com/jolpica/jolpica-f1) | Calendar, official results, points | CC BY-NC-SA 4.0 |
| [OpenF1](https://openf1.org) | Official practice and sprint qualifying results, and what the others lack, from 2023 | CC BY-NC-SA 4.0 |

`formats/` is generated from `core/session` by `npm run formats`. Do not edit it.

```bash
uv run --project pipeline pytest pipeline
```
