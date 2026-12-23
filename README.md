# RacePace

Replay a Formula 1 race, see where it was won, and argue about it with an AI race engineer that answers with the timing data.

It is being rebuilt from scratch and is not public yet. The seasons of 2020 to 2026 are in it: races, sprints and qualifying, and practice from 2023 on.

- **Replay.** Every car on the track, with the gap between two drivers as the timeline.
- **Comparisons that say what they count.** Which laps, on which tyres, and which were left out and why. With fewer than five fair laps there is no number.
- **An engineer that tests theories.** It calculates with the same code as the charts, shows what each claim rests on, and says when the data can't tell. Its test questions, answers and scores are in [`evals/`](evals/LOG.md).

## How it is made

| Folder | What it does |
|---|---|
| `pipeline/` | Python. Fetches a session, checks it against the official result and writes it as a file |
| `core/` | TypeScript. The session model and every calculation |
| `web/` | React. The screens and the replay |
| `engineer/` | The agent on Cloudflare, its conversations and its spending limits |
| `evals/` | Questions, graders and recorded runs |

The design is in [docs/DESIGN.md](docs/DESIGN.md), the reasons behind the structure in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), what each figure means in [docs/CALCULATIONS.md](docs/CALCULATIONS.md), and the rules for the code in [docs/ENGINEERING.md](docs/ENGINEERING.md).

## Run it

Needs Node 22 and [uv](https://docs.astral.sh/uv/).

```bash
npm ci
cp engineer/.dev.vars.example engineer/.dev.vars
uv run --project pipeline python -m pipeline 2026 abu-dhabi/race miami/qualifying
npm run files
npm run dev
```

Without an OpenAI key the engineer gives a recorded answer. `npm run check` runs the types, the lint and the tests.

## Data

[TracingInsights](https://github.com/TracingInsights) (Apache 2.0), [Jolpica](https://github.com/jolpica/jolpica-f1) and [OpenF1](https://openf1.org) (CC BY-NC-SA 4.0). Not affiliated with Formula 1.
