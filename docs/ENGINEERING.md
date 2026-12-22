# Code rules

For anyone, person or agent, who writes or reviews code here. [ARCHITECTURE.md](ARCHITECTURE.md) says where things go. This page says what a reviewer should stop.

**The question behind all of it:** what is the simplest thing that solves this? Fewest moving parts and ideas, not fewest lines. Ask it when choosing the approach, because by the time code exists it is too late. Prefer deleting to adding.

The old `backend/` and `frontend/` folders are exempt. They will be deleted.

## How to review

One reviewer per change, who did not write it and has not seen the author's reasoning.

1. Read what the change promises. Check that it does that, and only that.
2. Go through the rules below. Report a break with its rule number, the line, and what goes wrong because of it.
3. A bug counts only with a concrete input that breaks the code. "I would have done it differently" is not a finding.
4. Whoever acts on a finding checks it against the code first. Reviewers are sometimes wrong. After two rounds, list what remains and stop.
5. If a rule is wrong for the case, say so and propose changing the rule. Do not work around it.

**Blocks the change:** any broken rule marked **[B]**. Report all of those. For everything else, at most three comments per review, the ones that matter most.

## Boundaries

1. **[B]** `core` imports nothing from our other folders, and no network, React, clock, randomness or model code.
2. **[B]** `web` and `engineer` never import each other. They share only `core`.
3. **[B]** A figure shown to a visitor or the engineer is calculated in `core` and nowhere else. Formatting is fine. Two exceptions: the pipeline cleans and aligns source data, and the eval answers are calculated separately on purpose (rule 41).
4. **[B]** The view changes only through a command.
5. **[B]** One door per outside system. Only `pipeline/sources` knows how a source names its fields, only `engineer/agent` calls the model, only `engineer/data` reads stored files, only `engineer/limits` counts money.
6. A folder is used through its `index` file. Reaching into another folder's insides means the boundary is wrong.
7. Find where a change belongs before writing it. If something similar exists, extend it. Never leave two ways of doing the same thing. If the change does not fit, propose the refactor first.

Rules 1, 2 and 6 are also checked automatically on every change.

## Data

8. **[B]** Anything from outside is checked against its schema on arrival: files, requests, model output, sources. After that, trust the type and do not check again.
9. **[B]** A missing value is `null`. Never 0, an empty string or a guess. Anything we generate must be able to come out empty with a reason.
10. **[B]** A driver's team comes from the session entry, never from a list of drivers.
11. Units are in the name: `timeMs`, `distanceM`, `speedKph`. Dates carry their time zone.
12. Make wrong states impossible to write. Prefer one tagged type per case over a type with many optional fields.
13. Data is not changed in place. Functions return new values.
14. One word per idea, taken from the data model. If the code needs a new word, add it there first.

## Functions and files

15. A function does one thing, and its name says what it returns or changes.
16. Calculation is separate from reading, writing and drawing.
17. An expected outcome is a returned value ("can't tell", "limit reached"). A failure is raised.
18. **[B]** No silent failure. Catch an error only where it can be handled, or at the two edges that report it: the web response, and a tool's result to the model. No fallback that hides that something broke.
19. A function gets what it needs as arguments. No hidden global state. Settings are read once at start, and a missing one stops the server.
20. No abstraction for one user. Extract on the second real use, not the first imagined one.
21. No setting, flag, fallback or safeguard for a problem nobody has seen. Spending and security limits are the exception.
22. A file can be described in one sentence. Aim for under 400 lines. The checks warn at 500, and a long file with one clear job is fine.
23. Comments say why, in one line, and stand on their own. They never point to a document, a decision or a conversation.
24. Delete dead code. Git remembers it.

## The engineer

25. **[B]** The key, visitor addresses and internal errors never reach the prompt, a tool result, an answer or a trace.
26. **[B]** Every model call has a step limit, a time limit, a size limit and a budget. On the live site the budget is a reservation. In evals it is the run's own cap.
27. **[B]** Tools read race data or return a view command, and nothing else. A tool that stores something, fetches an address or runs code needs Estéfano's approval first.
28. **[B]** A change to the prompt, a tool, its description, the model, `core/analysis` or `core/rules` comes with an eval run of the affected groups, before and after.
29. **[B]** No checking, repairing, retrying or second model around the engineer's answers without Estéfano's approval. Checking that an answer has the right shape (rule 8) is not a guard.
30. When the agent misbehaves, read the trace first: what it saw, which tools it had, what it answered. Fix the cause at the lowest layer that works: model setting, then prompt or tool description, then the tool's shape, and a guard last.
31. Fix the kind of mistake, not the one case. A prompt line that names or paraphrases a test case is rejected.
32. The prompt states goals and principles, not a step for every case. A line is added only after a real run shows it is needed.
33. One word has one meaning across the prompt, the tool names and the tool results. Ambiguity costs more than length.
34. A tool is a thin wrapper: check the input, call `core`, return evidence. Its description says when to use it and when not to.
35. The prompt is a Markdown file next to the agent. The fixed part comes first and contains nothing that changes, so it is cached.

## The page

36. Every element and every word earns its place for someone seeing the screen for the first time. A change that adds something says what it would remove. What is not in the design is proposed, not added.
37. Colours, spacing and type come from the shared names. No raw colour in a component, except team colours from the data.
38. Every screen handles loading, missing data and failure as drawn in the design.
39. Everything works by keyboard and has a readable name. Colour is never the only signal. Reduced motion is respected. Nothing that changes every frame lives in React state.

## Tests

40. A test protects a promise: a requirement, a real bug, or a format another part reads. List the promises before the code. One test per promise, through the public entry point. A bug fix gets one test, the one that failed before the fix.
41. **[B]** Expected values come from the official result or a separate calculation, never from running the code and copying its output.
42. **[B]** Never weaken a test to make it pass. If the promise changed, say so.
43. Use real sessions as examples, including the awkward ones. Fake only the model and the network.
44. No tests of private helpers, prompt wording, model behaviour, library behaviour, or what the types already guarantee.

## Changes

45. **[B]** A change to something agreed in `docs/` needs Estéfano's yes first. New evidence is brought as a proposal.
46. One change, one purpose. Unrelated problems are reported, not fixed on the side.
47. A new dependency needs a reason. Read its current documentation, never write its code from memory, and confirm it is the official package.
48. Branches are `type/short-name`. Commits are `type:summary`, split logically. One pull request per build step.
49. Anything that can fail, be slow or cost money on the live site reports its outcome, time and cost, with the labels in [ARCHITECTURE.md](ARCHITECTURE.md#observability). An alert says what to do next.
50. "Done" means shown working: test output, a trace, an eval run or a screenshot. Say what was not checked.
