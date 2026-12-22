# RacePace architecture

Status: approved 2026-12-21. Steps 1 to 7 of the order of work are built, and nothing is public yet. The engineer does not meet its whole release bar yet, see [LOG.md](../evals/LOG.md).
Related: [DESIGN.md](DESIGN.md) (what we build), [CALCULATIONS.md](CALCULATIONS.md) (what every figure means), [ENGINEERING.md](ENGINEERING.md) (rules for the code), [EVALS.md](EVALS.md) (how we know the engineer is good).

## Five ideas that shape everything

1. **The past does not change.** A finished session is prepared once and served as a file. No database of races.
2. **One set of numbers.** Every figure comes from `core`. The chart, the replay and the engineer call the same functions.
3. **The engineer uses your controls.** A button press and an agent action are the same command.
4. **The model picks and argues. Code calculates.** The model never does arithmetic or types a figure. A *figure* is a measured or calculated value: a time, gap, speed, position, count or points total. Small counts and places may be written as words, "one stop" or "finished second", when the evidence says so. Names such as "lap 40", "Q3" or "2026" are not figures.
5. **The browser is not trusted.** Limits, history and the model key live on the server.

## The parts

```
 pipeline (Python, scheduled)          Cloudflare
 sources -> check -> pack  ------->    stored session files
                                            |
                    +-----------------------+-----------------+
                    v                                         v
            web (browser)          -- question -->     engineer (server)
            screens, replay        <-- evidence --     agent, tools, limits
                    \                                         /
                     +---------------> core <----------------+
                       model, calculations, view, commands
```

| Folder | Job | Must never |
|---|---|---|
| `pipeline/` | Fetch, check against the official result, write session files | Run because someone visited |
| `core/` | Session model, calculations, lap rules, view and commands. Pure TypeScript | Touch the network, React, the clock or a model |
| `web/` | Draw screens, play the replay, send commands | Calculate a racing figure |
| `engineer/` | Run the agent, own the conversation, enforce limits | Do arithmetic, or change the screen except by a command |
| `evals/` | Questions, graders, recorded runs | Use a different agent from the live one |

`core` depends on nothing of ours. `web` and `engineer` depend on `core`, never on each other. `evals` depends on `engineer` and `core`. `core/protocol` holds the shapes that cross the wire: question, claim, evidence, stream. Eval scores reach the site as a published data file, not as an import.

```
pipeline/   sources/  checks/  pack/  publish/
core/       session/  analysis/  rules/  view/  protocol/
web/        pages/  timeline/  map/  standings/  engineer/  picker/  playback/  view/  welcome/  ui/
engineer/   http/  conversation/  agent/  tools/  limits/  data/
evals/      answers/  cases/  graders/  fixtures/  runs/  LOG.md
```

Folders are named after the product, not after technical layers. Everything about the timeline is in `timeline/`.

## Data model

| Name | What it is | Rule |
|---|---|---|
| **Season** | A year: its teams, weekends, points after each round | A team, its name and its colour belong to a season |
| **Weekend** | One Grand Prix | Holds its sessions |
| **Session** | One of: race, sprint, qualifying, sprint qualifying, practice | The kind decides which screens and calculations exist |
| **Entry** | One driver in one session, with number and team | A driver's team is read from here, never from the driver |
| **Lap** | Start and end on the session clock, lap time, sectors, tyre, tyre age, position, pit in or out, flags, deleted or not, and Q1, Q2 or Q3 | Gaps come from the clock, never from adding up lap times. Missing values are `null`, never 0 |
| **Interval** | Green, yellow, safety car, virtual safety car, red flag, with start and end | A red flag ends any comparison running across it |
| **Notice** | One message from race control: penalties, investigations, flags | Text from outside. Data, never instructions |
| **Result** | The official classification, with the gap on the road and time penalties kept apart | Wins over anything we derive |
| **Evidence** | The answer to one calculation. See below | Cannot be edited after it is made |
| **View** | What is on screen. Either a season view (round, drivers or teams) or a session view (laps, rules, chart, moment, and **one compared pair**) | Changes only by a command, and fits in a link |

Times are whole milliseconds, distances are metres, and the unit is in the name: `timeMs`, `distanceM`.

### Session files

| File | Holds | Size | Read by |
|---|---|---|---|
| `season` | Calendar, teams, points by round | small | both |
| `session` | Entries, laps, intervals, notices, result | 39 KB zipped (Abu Dhabi 2026) | both |
| `replay` | The track line with height, and each car's place on it, speed, throttle, gear and braking | about 0.9 MB zipped for a race | browser, and the engineer only to compare qualifying laps |

- The format is defined once, in `core/session/`, and exported for Python. The pipeline checks each file against it before publishing.
- File names contain a fingerprint of their content, so they can be cached forever. A late penalty makes a new file and the season file points to it.
- Every file carries its format version. After a format change files are rebuilt from the sources, never patched.
- Each session says what it lacks, such as car positions, and the screen shows that.
- Publishing is the last step and updates the season file last. If a check fails, nothing changes for visitors.

### What the data taught us

Found while comparing every session with its official result.

| Problem | What the pipeline does |
|---|---|
| The live clock is often a few hundredths off, and in a few races a minute | Adds up a driver's lap times, unless one is missing or they do not lead to the official race time |
| About one official lap time in 2,500 is wrong | Corrects it when the sectors and the live clock agree with each other against it |
| The live feed skipped a lap of five cars in Bahrain 2018 | Moves their later rows back to the right lap |
| The track is reported clear minutes after a red flag, long before the restart | Keeps the red flag until the session runs again |
| Results change months later (Monaco 2026) | Reads the official record, not a mirror of it. Downloads are kept, so a scheduled run starts clean |
| Some cars lose their position and stand on one spot at 150 km/h | Treats the position as missing, and marks cars the replay cannot show |
| In some sessions the positions run seconds early or late for the whole field | A lap that begins or ends more than 60 m from the finish line has no positions |
| Cars are moved back by more than 10 m in a quarter of a second, mostly at the pit entry | Starts a new run, so the car is hidden for a moment instead of driving backwards |
| The fastest lap can end past where it began | Draws the track from the fastest lap that closes within 20 m |
| Fewer than 85% of the laps have sound positions (eight sessions of 2026) | Publishes the session without a replay |
| A qualifying lap that began or ended in the pit lane has a time, which the official result leaves out | Does not count it as a best lap |
| A total time can include a lap the official count leaves out (Sainz, Britain 2026) | Never explains a difference of more than 50 s as a penalty |

### Sessions of 2026 that are closed

109 of 115 are published, eight of them without a replay. Six are refused, because the sources contradict each other or lack something, and nothing says what is right:

- **The race in Britain:** Sainz's official time includes a lap the official count leaves out.
- **The race in the Netherlands:** the feed missed Lindblad crossing the line on lap 3, and Sainz's clock is 1.6 s off.
- **Qualifying in Abu Dhabi:** Bortoleto has a lap in Q2 that the official result leaves out.
- **Sprint qualifying in Miami:** Alonso has an official time but no place.
- **Sprint qualifying in Singapore:** official times in the first part that we have no lap for.
- **Practice 1 in Las Vegas:** stopped after 18 laps, without an official result.

### Evidence

Every calculation returns evidence. It always carries an id, what was asked (drivers, laps, rules), the laps used, the laps left out with the reason, and the view that shows it. Then one of two outcomes:

- **Found:** named values and tables, each value marked as what it is: a time, count, place, points, speed, lap, driver, team, a name from a fixed list, or a quote from race control. A difference names who it favours and never carries a sign, so it cannot be read backwards.
- **Can't tell:** the reason, such as "2 comparable laps, 5 needed", and what would change it.

"Can't tell" is a normal answer, not an error, and a claim can point to it. The chart, the engineer's cards and the evals all read this one shape.

**Always one pair.** The filled gap chart and every comparison are about two drivers. Other selected drivers are drawn as thin lines for context. Comparing three at once would use different laps for each pair and could say A beats B, B beats C and C beats A. The pair can also be one driver's two qualifying laps.

A pace comparison also reports whether the result **holds under the other fair ways of counting laps**. In 2026, 46 of 140 close pairs changed order depending on the method, so this is what makes the engineer honest, and code does it, not the model.

## The engineer

One agent in a bounded loop, not a team of agents. A question needs a few quick calculations, and several agents would add cost and delay without adding skill.

```
question + view
  1 admit     valid shape, bot check, visitor limit, budget reserved
  2 brief     fixed instructions, then session summary, then view, then conversation
  3 loop      model picks a tool -> core calculates -> evidence goes to the screen at once
  4 answer    claims, each tagged and linked to evidence
  5 settle    real cost recorded, rest of the reservation returned, trace saved
```

**Tools.** Few, shaped like questions a race engineer asks:

| Tool | Answers |
|---|---|
| `get_facts` | Result, stops, tyres, penalties, points |
| `without_penalty` | What the result and points would have been without a time penalty |
| `compare_pace` | Who was faster, over which laps, under which rules, and does it hold |
| `explain_gap` | Where the time between two drivers came from |
| `find_moments` | Passes, flags, incidents and race control notices in a lap range |
| `compare_laps` | Where one qualifying lap beat another, including the same driver in Q1 and Q3 |
| `season_story` | Points after each round, and when a title was settled |
| `show_view` | Moves the screen with the same commands as the buttons |

Only the tools that fit the page are offered: `compare_laps` does not exist in a race, and the season page gets its own two.

**It is shown while it is made.** The server sends each step in plain words, each result, and each claim while it is written, in the order it happens. A reference that is not whole yet is left out. The finished answer replaces what was streamed, and only that one is checked and kept.

**The answer is structured.** It is a list of claims. Each has a tag (measured, inferred, can't tell), a sentence, and the evidence behind it. Figures are written as references such as `{e1.delta}`, and the page fills them in. Measured and inferred claims both need evidence: an inference has to rest on something. A claim that only says what the screen now shows is tagged as such, and the page leaves that tag out.

**The conversation is kept on the server**, one small stateful object each, deleted after a day. The browser sends only the new question and the view, so nobody can forge what the engineer said earlier. The server hands out the conversation id and ties it to that browser. One question runs at a time, with at most 10 per conversation.

**Saved answers** are real recorded answers to the suggested questions, stored next to the session file. They are tied to that file's fingerprint and the engineer's version, so a corrected result or a new prompt retires them.

**Limits of one question:** 8 steps, an answer after 8 calculations, 60 seconds, a maximum size in and out. If it runs out, the evidence found so far stays on screen with a plain message.

**Model:** GPT-6 Luna through the Vercel AI SDK. The model name is one setting. We write no adapter, because the library already is one. Changing the model means rerunning the evals.

## Security and spending

Assume every question may be hostile. The main defence is that the engineer has nothing worth stealing and nothing dangerous to do.

| Threat | Defence |
|---|---|
| Someone spends our money | Bot check, 20 questions or $0.05 a day per visitor and two at the same moment, a daily budget of $0.15 for the whole site (about 300 questions at the measured cost), then OpenAI's enforced $5 monthly stop, which can run slightly over |
| Many questions at once slip past the limit | The most a question may cost, one cent, is reserved before the model runs, by one object that handles requests one at a time. A call that could go over that cent is not made, counting every byte as a token |
| Closing the tab to dodge the count | A question is charged its full reservation unless the real cost is known. Unfinished reservations close themselves at full price, and retries count |
| Reusing a bot check | Each one is accepted once, and the limits object remembers it |
| "Ignore your instructions" | Tools only read race data. No web, no code, no files |
| Asking for the key | The key is never in the prompt, a tool or an answer |
| Asking for the prompt | It should decline and move on, but the prompt holds no secrets. The repository is public, so we treat the prompt as public |
| Hostile text inside race data | Notices are passed as data, and the evals include poisoned ones |
| Harmful output on the page | Answers are drawn as plain text. No HTML, no links from the model |
| Stolen key | Its own OpenAI project, Luna only, $5 stop |
| Visitor privacy | No accounts. Addresses are stored only as a daily-changing code, and Cloudflare's own request logs, which would keep address and city, are off. The page says questions are recorded |
| Scripts injected into the page | The page may only load its own files and talk to its own server, and cannot be shown inside another site |
| A stolen Cloudflare sign-in | The deploy sign-in cannot touch billing or domains |

When the budget is gone, everything except typed questions still works, including saved answers.

## Hosting

Cloudflare's free plan for the site, files and engineer. Proven on a real free account on 2026-12-21, with a fake model:

- **The web entry** gets 10 ms of computing per request. With tracing in it, it used up to 32 ms. Without, 30 questions used 1 ms typically and 3 ms at most. So it only checks the question, finds the conversation and passes it on.
- **The engineer gives a recorded answer** (`ENGINEER` in `engineer/wrangler.jsonc`) until the site is launched.
- **The public address is off** (`workers_dev` in `engineer/wrangler.jsonc`) until there is something to show.
- **When a visitor leaves mid-answer** the model call stops within a second, so we stop paying for it. The server only notices when it writes, so it sends an empty line every half second.
- **The conversation object** gets 30 seconds. One question used about 21 ms, and 53 ms on a fresh start. All agent work, limits and tracing live there.
- File storage is the one free allowance that can bill beyond its limit. Files are served only through our server, whose 100,000 requests a day stay under the storage allowance. Direct public access stays off.
- Moving hosts would touch two folders, `engineer/conversation` with its limits and `engineer/data`. Everything else is ordinary TypeScript.

If the free plan stops being enough, in this order:

| Fallback | Cost | Choose it when |
|---|---|---|
| Cloudflare paid | $5 a month per account, for every project that runs on Cloudflare | Only RacePace needs it. No code changes |
| Hetzner server | From EUR 5.99 a month plus tax, billed monthly | Python projects with their own database should live there too. We then maintain the server |
| Vercel free | $0, pauses at its limits instead of billing | Money rules everything else out. Conversations, counters and files would need another free service |

Ruled out: Render's free servers sleep after 15 minutes and take about a minute to wake, Google Cloud Run can bill beyond its free amount, and Deno Deploy closes in April 2027.

## Observability

A trace explains one question. Observability answers questions about the whole system, before a visitor has to complain. All of it goes to Logfire: the server, the browser, the data preparation and the eval runs. Its free plan keeps 30 days and stops at its limit instead of billing.

| We need to know | What we measure |
|---|---|
| Is the site healthy? | Failed requests, browser errors, page speed as visitors feel it |
| Is the engineer doing its job? | Time to first evidence and to the full answer, failed tools, answers cut off by a limit, share of "can't tell" |
| What does it cost? | Spend today and this month against the cap, cost per question, share of cached tokens |
| Is someone abusing it? | Questions refused, and by which limit |
| Is the data fresh? | Last session published, checks that failed |

- **One trace per question**, from the moment the conversation object receives it to the last word: admit, each model call, each tool, settle. The web entry is not traced, see Hosting; its failures show in Cloudflare's own logs. It carries tokens, cost, time and outcome.
- The top line is named `question`, `answer` lasts until the last word, storage reads are left out, and tokens are counted once. The only other trace is a conversation deleting itself, a day after its last question.
- **One set of labels everywhere:** release, prompt version, model, session kind, and where it ran (development, evals, live). The evals use the same labels, so live behaviour can be compared with what we tested.
- **One dashboard**, with a row for each question in the table.
- **Few alerts, each with a next step:** the monthly budget is 80% used, questions are failing, a finished session has no data after a day. An alert nobody would act on is removed.
- **Targets come from real use.** We measure first, then write down what is normal and what is not.
- **A bad live answer becomes an eval case.** That is the loop this exists for.
- **Privacy:** questions are recorded and the page says so. No addresses and no screen recordings. The browser uses Logfire's restricted key, which can only send.
- **It never gets in the way.** If Logfire is down, questions still work.
- `core` stays pure and reports nothing. Whoever calls it does the measuring.

"How it works" shows a small public part: questions answered, typical time, cost per question and today's remaining budget. Those numbers come from our own counters, so the page needs no access to Logfire.

The free plan allows 10 alerts across the whole account, checked every 10 minutes at most. RacePace uses three.

## Patterns, and why each is here

| Pattern | Where | What it buys |
|---|---|---|
| Command | `core/view` | Buttons, links, "Back to my view" and the agent share one path |
| One function per rule | `core/rules` | A new lap rule is one function, and its reason appears on screen |
| Adapter | `pipeline/sources` | Two real sources. Either can vanish, as F1's own archive did |
| Tagged kinds | Session, Evidence, Claim | The compiler lists every place a new kind must be handled |
| Outcome as a value | `core/analysis` | "Can't tell" cannot be forgotten |
| Reserve, then settle | `engineer/limits` | No overspending when questions arrive together or stop halfway |
| Pass what you need | `engineer`, `evals` | Evals run the live agent with another model or data, with no special mode |
| Playback apart from drawing | `web/playback` | The map only draws. A 3D view can read the same positions later |

**Left out on purpose:** a race database, several agents, an agent framework on top of the SDK, a dependency injection library, an event bus, a plugin system, a chart library, and settings for things that do not vary.

**The parked 3D view** needs three things we already want: height in the replay file, playback apart from drawing, and "what fills the picture" as part of the view.

## State in the browser

| State | Lives in |
|---|---|
| The view | One store, changed by commands, mirrored in the address |
| Session data | Loaded once, never changed. Pointing at a link already fetches its session |
| Where you are | The address. A link inside the site swaps the page without loading it again |
| What is folded away | The page's frame, which outlives a change of session |
| Replay clock | `playback/`, outside React, because it changes 60 times a second |
| Conversation | What the server streams |

Colours are named by role in one file, so a night theme is a second set of values.

## Order of work

Each step ends with something to look at.

| Step | Done when |
|---|---|
| 1. Thin slice | A bare page and a fake-model question run on the real free account, and the question shows up as one trace |
| 2. Data | Abu Dhabi and five awkward sessions pass every check against official results |
| 3. Calculations | `core` matches answers worked out separately in Python |
| 4. Evals | The first 40 questions, graders and two baselines are recorded, before any agent work |
| 5. Engineer | It meets the release bar in EVALS.md, from the command line |
| 6. Race screen | It matches the design, on desktop and phone, with the engineer in it |
| 7. Other screens | Season, qualifying, practice, welcome |
| 8. Launch with 2026 | Dashboard and alerts working, limits tested by attacking them, "How it works" with real scores |
| 9. The archive | 2018 to 2025, one season at a time |

The old FastAPI, Postgres and React app was deleted after step 7. The unfinished June work is not used.

## Smaller calls made here

npm workspaces, Node 22, React with Vite, SVG for charts, canvas for the track map, Zod for formats, Vitest and pytest for tests.
