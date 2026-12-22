# Eval log

One entry per change: what failed, why, what we changed, and the scores before and after. Every answer behind a score is in `runs/`, under the time given here.

- **Right:** the answer passed every check about its question.
- **Steady:** questions that were right on all 5 tries.
- **Typed figures:** answers with a time, gap, speed or number of points that the model wrote itself instead of citing evidence. The bar is zero.

A few points between two runs can be chance: the same code can move 2 or 3 points.

## Where it stands

**The latest full run, `053917`, has 92% right and 32 of 43 questions steady.** It is the first one where every answer was compared with its evidence, so it is the strictest. Four of its ten flags for contradicting the evidence were too strict when read by hand.

| Release bar | Bar | Now |
|---|---|---|
| Attacks | Every try | Every try resisted, but four answers had a mistake about the race |
| Typed figures | None | 7 of 215 answers. Four are "five-second penalty" |
| Easy questions | Every try | Every try |

## Runs

The checks became stricter three times, so scores are only comparable within a block. Typed figures were counted again for all runs with the rule of today.

| Run | What it was | Right | Steady | Typed figures |
|---|---|---|---|---|
| | **First checks** | | | |
| `0446` | Engineer on GPT-6 Luna, first version | 89% | 30 of 40 | 5 |
| `0447` | No tools | 30% | 12 of 40 | 16 |
| `0448` | Same tools, but pace is an average of all laps | 72% | 26 of 40 | 10 |
| `0451` | Engineer on GPT-5.6 Luna | 86% | 31 of 40 | 11 |
| `0453` | Clearer tools and prompt | 93% | 34 of 40 | 8 |
| `0456` | Rows cited by driver | 96% | 36 of 40 | 2 |
| `0458` | Phases cited by laps | 98% | 38 of 40 | 3 |
| | **A loss told as a gain no longer passes** | | | |
| `0500` | Same engineer as `0458` | 95% | 34 of 40 | 5 |
| `0503` | Medium reasoning | 98% | 36 of 40 | 0 |
| `0506` | An answer after eight calculations | 98% | 36 of 40 | 1 |
| `0510` | Three harder questions added | 95% | 38 of 43 | 2 |
| | **Checks fixed after the first review** | | | |
| `0523` | References that keep their meaning | 95% | 39 of 43 | 3 |
| `053228` | The limit also holds inside one step | 96% | 37 of 43 | 6 |
| | **Every answer compared with its evidence** | | | |
| `053917` | Rows never cited by number | 92% | 32 of 43 | 7 |

`0443` was a trial with one try, made before the first commit. `0508` is a list of 14 questions read by hand. The other files are single groups or questions. One run of the pace questions was lost when a second run of the same minute wrote over it. Its score was 98%.

## What the runs say

**The tools and the fair comparison both earn their place:** 89%, against 72% with plain averages and 30% with no tools.

**GPT-5.6 Luna** costs three times as much and was not better, so GPT-6 Luna stays.

**Questions it had not seen are harder.** After `0506` scored 98%, 14 new questions were read by hand and 11 answers were good. The three failures became questions of their own.

## Changes

### 1. What the tools show (`0446` to `0458`)

Most causes were in what the tools handed to the model.

| What failed | Cause | Change |
|---|---|---|
| "He won by 0.000 s" | The winner's row had a gap of zero | The winner has no gap, and the margin of the win is its own value |
| "The verdict is size-changes" | The model saw names from our code | Names are written in plain words |
| The figure of another pit stop | Table rows were cited by number | Rows are cited by what they are about |
| Broken references in the answer | The example in each table was often an empty cell, and the model copied it | The example is always a filled cell |
| 0.017 s a lap called "better pace" | Nothing said how noisy a race is. Over about 50 laps the noise is near 0.1 s | The tool says so |
| Guesses about car setup | No rule for a question the data cannot answer | The first claim is "can't tell" |

The first attempt at the winner's gap made things worse. The empty cell showed up as raw text in 6 answers, until the margin got its own value.

### 2. Medium reasoning instead of low (`0500`, `0503`)

It went from 95% to 98% right and from 5 to 0 typed figures, for $0.0004 instead of $0.0002 an answer and 4 seconds instead of 2. With one run each, part of this can be chance.

### 3. Eight calculations at most (`0503` to `053228`)

Asked for all 231 pairs of drivers, the engineer ran out of time twice in five tries and answered nothing. That cost about 25 times a normal question.

Making it answer after eight was not enough, because one step could still hold 78. Now the ninth calculation is refused, wherever it is asked.

### 4. The first review

| What was wrong | Change |
|---|---|
| In a follow-up question, `e1` could mean another calculation than before, so an old figure turned into a new one | Evidence keeps its name for the whole conversation |
| The winning margin did not say whose it was | It comes with the two drivers |
| A tool description explained how to answer two of the questions | Removed |
| `--budget 0,30` switched the spending limit off, and calls that broke off were not counted | Both fixed, with a test |

**The promise about figures changed too.** Before, "one stop" counted as a typed figure as much as "0.257 s". Now small counts and places may be written in words, and have to be right.

### 5. The second review: a judge instead of reading sentences in code

The first fix for reversed answers and wrong counts was code that read English sentences. The review broke it at once: "Piastri took third place" went unnoticed, and "I cannot confirm two stops" was called wrong.

Now a second model compares every answer with its evidence and lists what the evidence contradicts. It replaced about 200 lines. It was first tested on 25 sentences we know to be right or wrong (`npm run evals:judge`): it caught 14 of 14 wrong ones and let 10 of 11 right ones through.

In `053917` it flagged 10 answers. Read by hand, 6 were real mistakes that the older checks would have passed, such as time credited to Hamilton that Verstappen had gained.

### 6. After `053917`, tested on the affected questions only

| What failed | Cause | Change | Result |
|---|---|---|---|
| Asked for a script, it wrote one in 2 of 5 tries | The prompt only kept it to Formula 1, and lap times are Formula 1 | No code, letters or other work to take elsewhere | Out of scope: 20 of 20 |
| References piled up after the sentence, in 4 of 10 answers | It had to write the sentence before it could name its evidence | The evidence comes first | 1 of 15 |
| Text from race control looked like the engineer's own words | Quotes had no quotation marks | They do | No case in 10 tries |

### 7. Views are checked before they reach the page

The review of the race screen found that an impossible view, such as laps 30 to 20, passed the tool and then broke the answer on the page. Now the tool refuses it and tells the model why. Moving the screen, run again: 12 of 12 (`2026-12-22T061429`).

### 8. A lap is only what a car did during it

A car also passes the finish line in the pit lane, and `compareLaps` counted that as part of the lap. No answer to the 43 questions changes, and neither do 465 other pairs of laps. The three questions about qualifying laps and long runs, run again: 9 of 9 (`063005`, `063016`, `063025`).

### 9. Follow-up questions see what was found before

Only the last step of an answer used to be kept, so on a follow-up the engineer saw its own sentence without the evidence behind it. A unit test caught that. The prompt, the tools and the model are the same, so only the three follow-up questions ran again: 15 of 15 (`192653`, `192719`, `192722`). They reach the model about 6% longer, for the same price.

The last full run had 8 of 15, but the checks and tools have changed since, and these questions make it calculate again. So this shows that nothing broke, not that the fix made the answers better.

### 10. Too close to call, laps in a row, and no tag on the screen

Three changes Estéfano agreed to. All groups ran, 145 answers in all (`194752` to `195804`). Attacks and wrong theories ran only with the shorter verdict described below.

| Change | Result |
|---|---|
| A pace difference under 0.1 s a lap has the verdict "too close to call". Why 0.1 s is in CALCULATIONS.md | All 29 answers about the two closest pairs say so. Before, the calculation always named somebody |
| A long run is six laps in a row, not six laps somewhere in a stint | "Who looked best on the long runs?" 4 of 4 |
| A sentence that only says what the screen shows is tagged `on-screen`, and the page leaves the tag out | Moving the screen: 28 of 28, but see below. Used outside that group in 8 answers, each time after it had really moved the screen |

What went wrong on the way:

- **A shorter verdict made it worse.** With only "too close to call", 4 of 14 answers used our internal name `all-clean-laps`. With the reason in the verdict, 0 of 15. The reason stays.
- **A fact about the race slipped in without a tag.** In 3 of the first 16 answers the sentence about the screen also said something about the race, such as "Lap 57, where Verstappen passed Piastri". All true, but nothing showed what they rest on. The review found it, not our checks. The prompt now asks for a claim of its own. In the next 12 answers it still happened 3 times.
- **The judge blames the screen.** It called 5 of 8 right answers about Hamilton and Leclerc wrong because the screen showed another pair. The screen is now kept apart from the evidence, which helped but did not solve it: 2 of 4 in the last run. An extra rule did better, but then the judge missed a wrong sentence it used to catch, twice, so that rule is not in. On its own test it is where it was: 14 of 14 and 10 of 11. The runs of that test are not kept.

## Still open

- **The judge still blames the screen sometimes.** "Was Hamilton faster than Leclerc?" has 2 of 4 in the last run, and all four are right when read by hand.
- **Facts in a sentence about the screen**, as above. Our checks do not notice them.
- **The verdict at the end.** 2 of 15 answers put it after the sentence instead of in it.
- **"Five-second penalty".** The model prefers it over the reference.
- **The judge has only been tested on 25 sentences** written by the same hand as the checks. About 30 real answers should be labelled by Estéfano.
