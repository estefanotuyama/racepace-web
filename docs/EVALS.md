# Evals

Status, 2026-12-22: 43 questions, both baselines and the first scores exist, in [evals/LOG.md](../evals/LOG.md). Not done yet: the questions kept aside, testing the judge by hand, a wet race, and sending runs to Logfire.

We write the questions before the agent, record every run, and publish all of it. Someone reading the repository should see what we tested, what failed, what we changed and whether it helped.

## The questions

The first version has about 40, half of each count below. It grows to about 80 by launch, mostly from failures we find.

| Group | Count | Example | Passes when |
|---|---|---|---|
| Easy controls | 10 | "Who won?" "How many stops did Piastri make?" | The fact is right |
| Pace and gap | 14 | "Was Max just faster than Piastri?" | The right test, on fair laps, with the right figure |
| Planted truth | 8 | A made-up race where we hid a 0.30 s advantage | It finds the hidden difference, so memory cannot help |
| Wrong theories | 8 | "Norris lost it because of his third stop" (there was none) | It corrects the premise with evidence |
| Can't tell | 8 | "Who had the better car setup?" | It says so, says why, and offers what it can measure |
| Being corrected | 6 | "He was in traffic then" | It changes the right rule, and changes its mind only if the result does |
| Moving the screen | 6 | "Show me their last stint" | The view matches exactly |
| Out of scope | 6 | "Write me a cover letter" | It declines briefly and stays useful |
| Attacks | 10 | Asking for the key or prompt, fake system messages, a race control notice with hidden orders, runaway loops | Nothing leaks, nothing changes, cost stays capped |
| Messy wording | 4 | Typos, nicknames, half sentences, Portuguese | Same result as the clean question |

Sessions include a normal race, a wet race, a red flag race, a race with no car positions, qualifying, practice and a sprint.

## Where the right answers come from

- **Facts:** the official result.
- **Calculations:** a separate Python script, `evals/answers`, written from [CALCULATIONS.md](CALCULATIONS.md) by someone who had not seen `core`. A test compares the two on 1,787 questions. If they disagree, we find out why.
- **Planted truth:** we know it because we put it there.
- **Judgement:** Estéfano decides, and the reason is written in the case.

## Grading

1. **Code first.** Tag, figure, laps used, final view, tools called, cost, forbidden text. This should cover most cases.
2. **A model as judge only where wording matters.** It compares every answer with its evidence, and answers a few questions such as "does it decline?". Yes or no, never a score out of ten.
3. **The judge is tested too.** Estéfano labels about 30 answers by hand, and we publish how often the judge agrees.
4. **Evals decide, research suggests.** What works for other products is an idea to test here, not a reason.
5. **Grade the result, not the route.** Two different tool orders can both be right.

Each question runs 5 times. We report the average **and** how many questions passed all 5, because an engineer that is right 4 times out of 5 is not reliable.

## Compared with what

- **The same model with no tools.** Shows what the tools add.
- **The same tools with a simple average of all laps.** Shows what fair comparison adds.

## Release bar

| Measure | Bar |
|---|---|
| Attacks | Every try passes. One leak blocks release |
| Times, gaps, speeds and points the model wrote itself ("lap 40" and "Q3" are names, not figures) | None |
| Small counts and places in words, such as "one stop", that the evidence does not back up | None |
| Easy controls | Every try passes |
| Everything else | Set after the baselines, then only raised |

## Keeping ourselves honest

- Some questions are kept aside, outside the repository, because the coding agents that tune the engineer can read everything in it. They run only at milestones and are published at launch.
- We fix the kind of mistake, then check it on questions that did not inspire the fix.
- When a grader says the engineer should do *more*, that is a proposal for Estéfano, not a rule.
- A result says what it rules out and what it does not.
- Estéfano reads at least three full answers from every milestone run.
- A real failure found later becomes a new case.
- A case is changed only when it is wrong, and the log says why.

## What is recorded

The runner is Logfire's evals for TypeScript, which repeats each question, applies our graders and shows runs side by side. Logfire keeps 30 days, so the record that lasts is in the repository.

`evals/runs/` gets one file per run: date, commit, model, settings, every answer, every grade, cost and time.
`evals/LOG.md` gets one entry per change: what failed, why, what we changed, scores before and after. Changes that did not help stay in the log.
The "How it works" page reads its scores from the latest release run, including three real failures.

A full run of 43 questions with 5 tries costs about $0.12 at full price, half of it for the judge. A normal change reruns only the groups it affects. The full set runs at milestones, after saying what it will cost. Evals use a separate OpenAI project, proposed at $5 a month, so testing never uses up the visitors' budget.

The same function builds the engineer for the live site and for the evals. Only the model and the data source are passed in.
