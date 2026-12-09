// KIT-OWNED. PreToolUse hook for Write/Edit/MultiEdit/NotebookEdit.
// Exit 2 blocks the action; stderr is shown to the agent as the reason.
import { relative, resolve } from 'node:path';
import {
  allGates,
  ENV_FILE,
  DEVELOPER_ONLY,
  isUnder,
  PRE_GATE_WRITABLE,
  readonlyPaths,
} from './lib/gates.mjs';

const raw = await new Response(process.stdin).text();
const input = raw ? JSON.parse(raw) : {};
const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const ti = input.tool_input || {};
const target = ti.file_path || ti.notebook_path;
if (!target) process.exit(0);

const abs = resolve(projectDir, target);
const rel = relative(projectDir, abs).split('\\').join('/');

function block(msg) {
  process.stderr.write(`Blocked: ${msg}\n`);
  process.exit(2);
}

// 1) Secret files are never touched, inside or outside the project (.env.example is fine).
if (ENV_FILE.test(abs)) {
  block('secret files (.env*) are edited by the developer only. New variable: add its NAME to .env.example and ask for the value in questions.md.');
}

// 2) Read-only external folders (.claude/readonly-paths), e.g. an existing app used as source.
for (const dir of readonlyPaths(projectDir)) {
  if (isUnder(abs, dir)) block(`${dir} is read-only for agents (.claude/readonly-paths).`);
}

if (rel.startsWith('..')) process.exit(0); // outside the project: Claude Code's own permissions apply

// 3) Approvals and safety machinery belong to the developer.
for (const [re, msg] of DEVELOPER_ONLY) {
  if (re.test(rel)) block(msg);
}

// 4) Migrations are generated, never hand-written.
if (/(^|\/)(drizzle|migrations)\/.*\.(sql|json)$/.test(rel)) {
  block('do not hand-write migration files. Change the Drizzle schema and run `pnpm db:generate`.');
}

// 5) Before all approvals only planning documents may change.
if (!PRE_GATE_WRITABLE.some((re) => re.test(rel))) {
  const open = allGates(projectDir).filter((g) => !g.ok);
  if (open.length) {
    const list = open.map((g) => `- ${g.gate}: ${g.reason}`).join('\n');
    block(
      `code and configuration changes are locked until all approvals are valid:\n${list}\n` +
        'Summarize for the developer what to review and ask them to run `bash scripts/approve.sh <gate>` in a terminal.'
    );
  }
}

process.exit(0);
