---
description: Prepares an approval (spec | architecture | plan). Only the developer can grant it, in a terminal.
argument-hint: "spec | architecture | plan"
model: sonnet
---
Requested approval: $ARGUMENTS

You cannot and must not grant approvals yourself. Answer in the chat language from `AGENTS.project.md`.

1. Check the state with `node scripts/tickets.mjs gates`.
2. Summarize for the named gate in at most 12 lines what the developer confirms by approving: key points, open `proposed` ADRs (approving the architecture offers to accept them), assumptions from `assumptions.md` that concern this document, open questions in `questions.md`.
3. If there are open blocking questions, advise against approving and name them.
4. End with exactly this command in its own code block:
   `bash scripts/approve.sh $ARGUMENTS`
