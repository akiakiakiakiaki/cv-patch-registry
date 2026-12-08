---
description: Before a client demo. Creates screenshots of all screens (mobile/desktop, light/dark) and has them checked against the UI guidelines. Apps only.
argument-hint: "[optional: screens/flows]"
model: sonnet
---
Scope: $ARGUMENTS

Answer in the chat language from `AGENTS.project.md`. If `spec.md` sets the project type `library`: say that there is no UI to check and stop.

1. Have the `test-runner` subagent run the screenshot suite (`pnpm test:screens`; if it does not exist yet, propose it as a `CHG` ticket and stop). Result: `test-results/screens/`.
2. Commission the `ui-reviewer` subagent with the screenshot folder.
3. Result for the developer: overall impression, "blocks demo" findings first.
4. Ask once at the end: create tickets from the findings (`/feedback`) or go through them together first?

Hint to the developer if Supabase Free is used: wake the project before the demo (it pauses after ~1 week of inactivity).
