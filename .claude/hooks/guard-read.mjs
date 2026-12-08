// KIT-OWNED. PreToolUse hook for Read/Grep/Glob: secret files (.env*) are never read,
// inside or outside the project (e.g. in a read-only source repo). .env.example is fine.
import { resolve } from 'node:path';
import { ENV_FILE } from './lib/gates.mjs';

const raw = await new Response(process.stdin).text();
const input = raw ? JSON.parse(raw) : {};
const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const ti = input.tool_input || {};

const paths = [ti.file_path, ti.path].filter(Boolean).map((p) => resolve(projectDir, p));
const globs = [ti.glob, ti.pattern && input.tool_name === 'Glob' ? ti.pattern : null].filter(Boolean);

const hit =
  paths.some((p) => ENV_FILE.test(p)) ||
  globs.some((g) => /(^|[\\/{,*])\.env(?!\.example\b)/.test(g) && !/^\*?\.env\.example$/.test(g));

if (hit) {
  process.stderr.write(
    'Blocked: secret files (.env*) are not read by agents. Ask the developer for the variable NAME in questions.md; values stay with the developer.\n'
  );
  process.exit(2);
}
process.exit(0);
