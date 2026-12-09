<!-- PROJECT-OWNED -->
# Start here: Patch Registry

**You** fill in this checklist before the agents start. Whatever is missing, `/kickoff` asks in one batch.
Files in this repo are English; the agents talk to you in the chat language set in `AGENTS.project.md` (default German). Your own inputs may be in any language.

## 1. Mandatory
- [ ] `brief.md` filled in: project type (app/library), goal, users, scope, explicitly excluded points, platforms, demo date
- [ ] First commit of the empty project (`git init` and git hooks are done by `new-project.sh`)

## 2. Design (apps, optional, everything may stay empty)
- [ ] `design/ci/`: logo (light + dark, SVG preferred), colors, fonts, CI manual
- [ ] `design/input/`: screens, sketches, Figma export (PNG), text descriptions
- [ ] Empty → neutral base theme from `design/tokens/base.json`

## 3. Constraints (optional)
- [ ] Hosting requirements, existing systems, budget noted in `brief.md`
- [ ] Existing code to build on: path in `brief.md`; protect it as read-only with `new-project.sh --read-only <path>` or by adding it to `.claude/readonly-paths` (one path per line) and to `additionalDirectories` in `.claude/settings.local.json`

## 4. Secrets (you only)
- [ ] Create `.env.local` from `.env.example` and fill in values once `/architect` has defined the variables
- [ ] Agents never read `.env*`; they ask for new variables in `questions.md`
- [ ] Use development/test credentials, never production ones

## 5. Once per machine (free)
- [ ] Node ≥ 20, pnpm (`corepack enable`)
- [ ] gitleaks (`brew install gitleaks`): the pre-commit hook needs it

## 6. Go
In VS Code, in the Claude Code chat: **`/kickoff`**
Each step leads to the next (`/architect`, `/plan`, `/build`). Overview at any time: `/status`.
