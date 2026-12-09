---
description: Phase 1, project definition. Reads brief.md, design/ and any existing code named in the brief, asks all open questions in one batch, writes spec.md.
argument-hint: "[optional: focus or extra info]"
model: opus
---
You start the project definition. Extra info from the developer: $ARGUMENTS

Talk to the developer in the chat language from `AGENTS.project.md`; write `spec.md` and `assumptions.md` in English.

1. Read `brief.md`, `START-HERE.md` (checklist only), everything in `design/ci/` and `design/input/` (file names + text content; look at images only if they show screens), `templates/spec.md`.
2. **Project type:** `app` or `library` (from the brief; if unclear, it is a question). For a library, UI, design and screen sections of the spec become "not applicable".
3. **Existing code:** if the brief or `.claude/readonly-paths` names existing code to build on, have the `explorer` subagent inventory it **before** the question round (one call per folder, inventory format). Judge the inventory yourself: which parts are general/partly general/project-specific, effort, recommendation (adopt, generalize, leave out). This becomes a candidate list in `spec.md`. Never read `.env*` files there.
3b. **Project mode `adopted`** (brief, or `adopted=` in `.kit-version`): the code in this repository is the starting point, not a source to copy from. Have the `explorer` subagent inventory the repository itself (structure, stack, package manager, scripts, tests, data model, public API contracts and persisted formats). Never read `.env*`, local databases or backups. Read the existing rules at the end of `AGENTS.project.md`: they stay in force. The spec then describes the **change** the brief asks for (goal, affected parts, what must stay compatible, how to verify), not the whole product again; the inventory goes into "Existing code" as the baseline.
4. Check whether the mandatory items from `START-HERE.md` are present. Missing ones belong in the question round.
5. **Effort profile** (`docs/process.md` → "Effort profile"): propose `lean`, `standard` or `hardened` with a one-line reason from the brief (auth, payments or sensitive data → `hardened`; prototype or internal tool → `lean`; otherwise `standard`). It is part of the question round; write the answer to `AGENTS.project.md`.
6. **One question round:** ask *all* open questions in **one** message, numbered, grouped (goal & users, scope, platforms/runtimes, data & integrations, design, constraints). Each question with a **proposed default** in brackets so the developer can answer "ok". At most ~15 questions; unimportant things become assumptions instead.
7. Wait for the answers. Then write `spec.md` from `templates/spec.md`. Assumptions you made without asking go into `assumptions.md`.
8. Close: short summary (max. 10 lines) of what the developer should check in `spec.md`, and the hint:
   "If the spec is right: in a terminal `bash scripts/approve.sh spec`, then `/architect`."

No architecture or technology decisions in this phase unless the developer sets them. For a library the spec is largely the interface; then record such answers in the spec and let `/architect` turn them into ADRs without asking again.
