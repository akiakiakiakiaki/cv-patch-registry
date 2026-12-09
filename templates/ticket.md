---
id: T-000
title: Short, concrete title
type: feature        # feature | change | bug | chore | spike
status: draft        # draft | ready | in_progress | blocked | done
epic: E-00
priority: P1         # P0 (now) | P1 | P2
complexity: M        # S | M | L  → drives the model (S: haiku, M/L: sonnet)
model: auto          # auto | haiku | sonnet | opus (overrides complexity; auth/security: at least sonnet)
areas: [ui]          # ui | api | db | auth | security | infra | docs | test
platforms: [web]     # apps only: web | ios | android
depends_on: []
requires_approval: false
desktop_enhancement: false   # apps only
---

## Goal
One sentence from the user's view: As <role> I want <…> so that <…>.

## Context
- Spec: `spec.md#…` (F-xx)
- Architecture/ADR: …
- Design: `design/input/…` (if any)

## Acceptance criteria
1. **Given** … **When** … **Then** …
2. …

## Test plan
- Unit: …
- Component: … (states loading/empty/error)
- Integration: …
- E2E: … (mobile + desktop)

## Implementation notes
Affected areas, ports, page template, particulars. Do not pre-empt a solution the implementer can find better.

## Definition of Done
- [ ] Acceptance criteria covered by tests, green
- [ ] Lint + typecheck green
- [ ] Theme tokens only (apps), library ports only
- [ ] Assumptions in `assumptions.md`, no open blocking questions
