<!-- KIT-OWNED -->
# MCP: prepared, off by default

**What MCP is:** an interface through which the agent uses tools of external systems (read Figma, Jira tickets, a browser).
**What MCP is not:** an orchestrator. Flow, approvals, permissions, state and model choice are controlled by commands, hooks, `settings.json` and the files in the repo.

## Rule of thumb: CLI before MCP
| Task | Use |
|---|---|
| Git, branches | `git` |
| GitHub (issues/PRs, later) | `gh` CLI |
| Database, migrations | `drizzle-kit`, `psql` |
| Tests, screenshots | `playwright test` |
| One-time Figma import | MCP `figma` |
| Exploratory browser checks | MCP `playwright` (optional) |
| Jira/Confluence | MCP `atlassian` (later) |

## Cost when idle
Nothing enabled = no `.mcp.json` = **zero** overhead. Active servers are loaded lazily by Claude Code (tool names only until a tool is needed). `/context` shows the actual usage.

## Usage
```
node scripts/mcp.mjs list
node scripts/mcp.mjs enable figma
node scripts/mcp.mjs disable figma
```
Then `/mcp` in Claude Code (sign-in, status). Claude Code asks once to confirm project servers from `.mcp.json` on the first start.

## Secrets
Only `${VAR}` placeholders in the templates. You set the values in your shell environment (e.g. `~/.zshrc` with values from the macOS keychain: `export GITHUB_MCP_PAT="$(security find-generic-password -s github-mcp -w)"`). OAuth servers store their tokens securely themselves.
