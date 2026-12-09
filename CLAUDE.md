<!-- KIT-OWNED: overwritten by kit-update. -->
@AGENTS.md
@AGENTS.project.md

# Claude Code specifics

## Roles and models
- Subagents in `.claude/agents/` have their model fixed in the frontmatter. Delegate work to them instead of doing everything in the main context.
- Ticket implementation: model by the ticket's `complexity` (S → haiku, M → sonnet, L → sonnet). **Tickets with `areas` auth or security use at least sonnet.** `model:` in the ticket overrides. If an attempt fails, escalate **one** level; never retry several times with the same model.
- Details: section "Model routing" in `docs/process.md`.

## Batching small fixes
When the developer sends the **third small, independent** change request in a row in this session, ask once (in the chat language):
"These are several small things. Shall we collect them with `/note` in the inbox and process them together with `/feedback`? That saves quota."
Do not ask again until the developer batches on their own or a new session starts.

## Context
- After each finished ticket is a good moment for `/clear`. The state lives in the files.
- If a context compaction happened, mention it in one line in the next reply.
