<!-- KIT-OWNED -->
# Process

## Phases and approvals

| Phase | Command | Result | Approval (developer only, terminal) |
|---|---|---|---|
| 1 Project definition | `/kickoff` | `spec.md` | `bash scripts/approve.sh spec` |
| 2 Architecture | `/architect` | `architecture.md`, `decisions.md` | `bash scripts/approve.sh architecture` |
| 3 Planning | `/plan` | `backlog/*.md`, `backlog/PLAN.md` | `bash scripts/approve.sh plan` |
| 4 Implementation | `/build` | code, tests, commits | at milestones: `/security-check`, `/demo-check` (apps) |

**How approval works technically:** `approve.sh` stores the document's hash in `.approvals/<gate>.sha256`. Until all three approvals are valid, a hook lets agents write only planning documents (root-level `*.md`, `backlog/`, `docs/`, `design/`, `.env.example`); code, configuration, examples and scripts are locked. If an agent changes an approved document (e.g. the spec after feedback), the approval becomes invalid until the developer approves again. Agents can neither write nor run `.approvals/` and `approve.sh`. Approving the architecture offers to set the `proposed` ADRs to `accepted`.

## Project type
`spec.md` states `app` or `library`. A library has no UI: no design tokens, no screens, no E2E UI tests, no `/demo-check`; `platforms`/`desktop_enhancement` in tickets are omitted. `/architect` leaves out the app ADRs.

## Project mode
`new` (default) or `adopted`: the kit was added to an existing repository with `new-project.sh --adopt`. In an adopted project the existing code is the baseline. The spec describes the change, `/architect` records the existing stack as accepted ADRs, and `/plan` starts with a **Baseline** epic instead of a walking skeleton. The project's former agent rules live at the end of `AGENTS.project.md` and stay in force. Bigger changes run on a feature branch that is checked out before `/build`, so ticket branches merge into it and not into `main`.

## Lanes for changes

| Lane | When | How |
|---|---|---|
| **Quick** | texts, spacing, small bugs, no new behaviour, no sensitive `areas`, < ~50 lines | `/quick <request>` → implementation + `CHG` ticket afterwards |
| **Feedback** | new or changed behaviour | collect with `/note` or directly `/feedback` → tickets → `approve.sh plan` → `/build` |
| **Decision** | architecture, data model, auth, deviation from an ADR | `/feedback` → ADR `proposed` + tickets → `approve.sh architecture` + `plan` |

Rule of thumb: when in doubt, the higher lane.

## Questions and assumptions
- **Not blocking:** the agent picks a default and notes it in `assumptions.md`. The developer sees it at the next approval or in `/status`.
- **Blocking:** entry in `questions.md` (with a proposed default), ticket `blocked`, work continues with independent tickets.
- Questions are **always batched**: at the end of a phase or of a `/build` run.

## Tickets
- Template: `templates/ticket.md`. Status: `draft → ready → in_progress → done` or `blocked`.
- **Vertical slices**: a ticket delivers a usable piece of function through all layers.
- **Size**: must fit one agent session. `complexity`: S (< ~1 h of developer time, clearly scoped), M (up to ~½ day), L (up to ~1 day; split anything larger).
- `areas` drives review and security: `ui`, `api`, `db`, `auth`, `security`, `infra`, `docs`, `test`.
- `requires_approval: true` for destructive migrations and anything that irreversibly affects data or costs.

## Effort profile
Rigor costs quota and time. Each project picks a profile in `/kickoff` (written to `AGENTS.project.md`; missing = `standard`). The developer can change it, e.g. `lean` for a prototype and `hardened` before going live.

| | lean | standard | hardened |
|---|---|---|---|
| Typical project | prototype, internal tool, one-off | normal app or library | auth core, payments, sensitive personal data |
| `/security-check` | before a release only | triggers in "Security rhythm" | plus after every ticket with `areas` auth/security |
| Findings that become tickets | critical, high | critical, high, medium | all; low as P2 |
| Live tests against real services | smoke test of each adapter | plus contract tests | plus concurrency/abuse cases |
| `ticket-checker` | once; gaps → questions | once + once after changes | same as standard |
| Epic review | only epics with `areas` auth/db/security | every epic | every epic |

Rules for every profile:
- **Every proposal of extra work** (more tests, hardening, another review round, refactoring) names its rough cost (tickets, build rounds) and whether it **blocks** the current goal or release. Non-blocking ideas go to `inbox.md` by default and are decided later, ideally after real use.
- Do not grow the scope silently: when work turns into more than the brief or the ticket asked for, say so and let the developer choose.

## Review rule
A ticket is **trivial** when all of these hold:
- diff < ~50 lines (excluding generated files and tests)
- no `areas` from {auth, db, security, api, infra}
- no new dependency
- tests present and green

Trivial → automated checks + the implementer's self-check only.
Non-trivial → `reviewer` subagent.
Additionally **one** review over the whole diff at the end of each epic (finds problems between tickets, cheaper than many single reviews); with profile `lean` only for epics with `areas` auth/db/security.

## Model routing
| Role | Model | Reason |
|---|---|---|
| `/kickoff`, `/architect`, `/plan` | opus | rare, consequential |
| `/build` (orchestrator), `/feedback`, `/quick` | sonnet | mostly routine |
| `implementer` | by `complexity`: S → haiku, M/L → sonnet; `areas` auth/security → at least sonnet | cost matched to the task, no cheap model on security code |
| `explorer`, `test-runner`, `/note`, `/status` | haiku | reading and summarizing |
| `scripts/check.mjs`, `scripts/tickets.mjs` | none | deterministic work (checks, bookkeeping) costs no tokens |
| `reviewer`, `ticket-checker`, `ui-reviewer` | sonnet | judgement needed |
| `security-reviewer` | opus | mistakes here are expensive |

- **Escalation:** if an attempt fails, exactly one level up (haiku → sonnet → opus). Never several times with the same model.
- **The biggest saving** is keeping long output out of the context: `scripts/check.mjs` prints only failures, searches run in the `explorer` subagent.
- **Tight Pro quota:** set `model: opus` → `model: sonnet` in `.claude/commands/{kickoff,architect,plan}.md`. For pure translation or formatting work, switch the session to sonnet with `/model sonnet`.
- Pro quota: rolling 5-hour window + weekly limit, shared with the Claude chat. An interrupted `/build` run resumes on the next call: `tickets.mjs resume` shows each ticket left `in_progress` and its next step, so finished work is not redone.

## Token economy
- `/note` collects wishes almost for free; `/feedback` processes them in one batch.
- `/clear` after each ticket or phase. `/build` stops after each finished epic and recommends it.
- Checks with `node scripts/check.mjs` and the `/build` bookkeeping (`start`, `report`, `finish`, `resume`) with `node scripts/tickets.mjs`: no tokens for work a script does better.
- `node scripts/tickets.mjs` instead of reading all tickets.
- Keep `AGENTS.md` and `AGENTS.project.md` short: they are loaded in every session. English text is also slightly cheaper in tokens than German.
- CLI before MCP (see `mcp/README.md`).

## Git hooks
`.githooks/` (activated by `new-project.sh`, for fresh clones by the `prepare` script from the walking skeleton):
| Hook | Checks | Why there |
|---|---|---|
| `pre-commit` | gitleaks on staged changes, lint, typecheck | fast; no tests, so a commit with a deliberately red test stays possible |
| `pre-merge-commit` | lint, typecheck, tests | `/build` merges with `--no-ff`: main only gets green code |
| `pre-push` | lint, typecheck, tests (projects with browser tests: `run_e2e`, i.e. build + E2E) | before anything leaves the machine |

**Verified states:** a green step is recorded with the git tree hash of the checked files in `.git/kit-verified` (by the hooks and by `scripts/check.mjs`). A hook skips a step that is already green for exactly that state: after `/build` (ticket checks, merge hook) a push usually takes seconds. Any changed or new file gives a new hash and the step runs again. Not covered by the hash: environment values and installed dependencies; after changing those, run `node scripts/check.mjs --force --e2e`. The production build runs only together with the E2E tests (it exists for them; Vercel builds again on deploy). gitleaks always runs.

Live tests against real services never run in hooks. Agents never skip hooks (`--no-verify` is blocked). Hooks are local; server-side protection would be CI.

## Database: expand → migrate → contract
1. **Expand:** add the new column/table, the old one stays.
2. **Migrate:** code writes both or reads the new one; backfill.
3. **Contract:** remove the old structure, own ticket with `requires_approval: true`.

Open contract steps are listed with their **condition** in `docs/db/pending-contractions.md`. `/build` (at epic end) and `/status` report when a condition may be met.

## Security rhythm
`/security-check` reviews only the delta since the last entry in `docs/security/review-log.md`. Triggers:
- end of an epic with `areas` auth/db/security/api/infra or new dependencies
- points marked as security milestones in `PLAN.md`
- before every client demo or release
Not after every ticket. The effort profile adjusts this (`lean`: before a release only; `hardened`: also after tickets with `areas` auth/security).
