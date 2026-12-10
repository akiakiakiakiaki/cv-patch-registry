#!/usr/bin/env node
// KIT-OWNED. Runs the project's checks and prints a short summary instead of full logs.
// Replaces the test-runner subagent for ordinary checks (no LLM tokens for running tests).
//
//   node scripts/check.mjs                 lint → typecheck → unit tests (+ E2E if UI files changed)
//   node scripts/check.mjs --e2e           always include E2E
//   node scripts/check.mjs --no-e2e        never include E2E
//   node scripts/check.mjs --only typecheck,unit
//   node scripts/check.mjs --base <ref>    branch/commit the change is compared to (default: main)
//   node scripts/check.mjs --all           keep going after a failing step
//   node scripts/check.mjs --force         run steps that are already green for this exact state
//
// Steps use package.json scripts: lint, typecheck, unit = "test:run" or else "test" (with CI=true),
// e2e = "test:e2e" (after "build" if defined: browser tests run against a fresh production build).
// A missing script is skipped. Full logs: .claude/runs/check-<step>.log.
// Green steps are recorded with the tree hash of the checked files in .git/kit-verified (shared with
// the git hooks, see .githooks/_lib.sh): a step already green for exactly this state is skipped, and
// pre-push skips it for a commit with the same files.
// E2E runs automatically when the change touches paths listed in .claude/e2e-paths
// (one path prefix per line, project-owned) or, without that file, the defaults below.
// Exit code: 0 = GREEN, 1 = RED, 2 = usage error.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { summarize } from './lib/output.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const runs = join(root, '.claude', 'runs');
const DEFAULT_E2E_PATHS = [
  'src/app/', 'app/', 'src/components/', 'components/', 'src/i18n/', 'messages/', 'locales/',
  'e2e/', 'playwright.config', 'src/middleware', 'middleware.', 'src/proxy', 'proxy.',
];

function parseArgs(argv) {
  const o = { e2e: 'auto', only: null, base: 'main', all: false, force: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--e2e') o.e2e = 'yes';
    else if (a === '--no-e2e') o.e2e = 'no';
    else if (a === '--all') o.all = true;
    else if (a === '--force') o.force = true;
    else if (a === '--only') o.only = (argv[++i] || '').split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--base') o.base = argv[++i];
    else { console.error(`Unknown option ${a}. See the top of scripts/check.mjs.`); process.exit(2); }
  }
  return o;
}

function packageManager() {
  if (existsSync(join(root, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(join(root, 'package-lock.json'))) return 'npm';
  return 'pnpm';
}

function scripts() {
  const f = join(root, 'package.json');
  if (!existsSync(f)) return {};
  try { return JSON.parse(readFileSync(f, 'utf8')).scripts || {}; } catch { return {}; }
}

function git(args) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  return r.status === 0 ? r.stdout : '';
}

// Files changed against the base (committed on this branch) plus uncommitted and untracked files.
function changedFiles(base) {
  const mb = git(['merge-base', base, 'HEAD']).trim();
  const committed = mb ? git(['diff', '--name-only', `${mb}...HEAD`]) : '';
  const local = git(['status', '--porcelain', '--untracked-files=all'])
    .split('\n').filter(Boolean).map((l) => l.slice(3).split(' -> ').pop());
  return [...new Set([...committed.split('\n').filter(Boolean), ...local])];
}

// Tree hash of the working tree as the checks see it (tracked + untracked, .gitignore respected),
// computed in a temporary index so the real index stays untouched. Same method as .githooks/_lib.sh.
function worktreeTree() {
  const tmp = git(['rev-parse', '--git-path', 'kit-index.tmp']).trim();
  if (!tmp) return '';
  const idx = resolve(root, tmp);
  const env = { ...process.env, GIT_INDEX_FILE: idx };
  rmSync(idx, { force: true });
  spawnSync('git', ['read-tree', 'HEAD'], { cwd: root, env });
  const add = spawnSync('git', ['add', '-A'], { cwd: root, env });
  const tree = add.status === 0 ? spawnSync('git', ['write-tree'], { cwd: root, env, encoding: 'utf8' }).stdout.trim() : '';
  rmSync(idx, { force: true });
  return tree;
}

function verifiedFile() {
  const p = git(['rev-parse', '--git-path', 'kit-verified']).trim();
  return p ? resolve(root, p) : '';
}

function isVerified(tree, key) {
  const f = verifiedFile();
  return Boolean(tree && f && existsSync(f) && readFileSync(f, 'utf8').split('\n').includes(`${tree} ${key}`));
}

function markVerified(tree, key) {
  const f = verifiedFile();
  if (!tree || !f) return;
  const lines = existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean) : [];
  lines.push(`${tree} ${key}`);
  writeFileSync(f, lines.slice(-500).join('\n') + '\n');
}

function e2ePaths() {
  const f = join(root, '.claude', 'e2e-paths');
  if (!existsSync(f)) return DEFAULT_E2E_PATHS;
  return readFileSync(f, 'utf8').split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
}

const opts = parseArgs(process.argv.slice(2));
const pm = packageManager();
const s = scripts();
const unitScript = s['test:run'] ? 'test:run' : s.test ? 'test' : null;

const steps = [
  { name: 'lint', script: s.lint ? 'lint' : null },
  { name: 'typecheck', script: s.typecheck ? 'typecheck' : null },
  { name: 'unit', script: unitScript },
  { name: 'build', script: s.build && s['test:e2e'] ? 'build' : null, withE2e: true },
  { name: 'e2e', script: s['test:e2e'] ? 'test:e2e' : null },
];

let e2eReason = '';
if (opts.e2e === 'yes') e2eReason = 'requested';
else if (opts.e2e === 'auto') {
  const prefixes = e2ePaths();
  const hit = changedFiles(opts.base).find((f) => prefixes.some((p) => f.startsWith(p)));
  if (hit) e2eReason = `changed ${hit}`;
}

mkdirSync(runs, { recursive: true });
const report = [];
let red = false;
const tree = worktreeTree();
const e2eWanted = opts.only ? opts.only.includes('e2e') : Boolean(e2eReason);
const e2eVerified = !opts.force && isVerified(tree, 'e2e');

for (const step of steps) {
  if (step.withE2e) {
    // The build exists for the browser tests: only when they run, and not when they are already green.
    if (!step.script || !e2eWanted || e2eVerified) continue;
  } else if (opts.only && !opts.only.includes(step.name)) continue;
  if (step.name === 'e2e' && !opts.only && !e2eReason) { report.push(`– e2e: skipped (no UI change; --e2e to force)`); continue; }
  if (!step.script) { report.push(`– ${step.name}: no script in package.json`); continue; }
  if (red && !opts.all) { report.push(`– ${step.name}: not run (earlier step failed)`); continue; }
  if (!opts.force && isVerified(tree, step.name)) { report.push(`✔ ${step.name}: already green for this exact state (skipped; --force to rerun)`); continue; }

  const started = Date.now();
  const r = spawnSync(pm, ['run', step.script], {
    cwd: root, encoding: 'utf8', env: { ...process.env, CI: 'true', FORCE_COLOR: '0' }, maxBuffer: 256 * 1024 * 1024,
  });
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  const output = `${r.stdout || ''}\n${r.stderr || ''}`;
  const log = join(runs, `check-${step.name}.log`);
  writeFileSync(log, output);
  const why = step.name === 'e2e' && e2eReason ? `, ${e2eReason}` : '';

  if (r.status === 0) {
    markVerified(tree, step.name);
    report.push(`✔ ${step.name} (${pm} run ${step.script}, ${secs}s${why})`);
  } else {
    red = true;
    report.push(`✘ ${step.name} (${pm} run ${step.script}, ${secs}s${why}), full log: .claude/runs/check-${step.name}.log`);
    report.push(summarize(output).split('\n').map((l) => `    ${l}`).join('\n'));
  }
}

console.log(`Status: ${red ? 'RED' : 'GREEN'}`);
console.log(report.join('\n'));
if (red) console.log('\nRead more only from the log with grep or a line range, never the whole file.');
process.exit(red ? 1 : 0);
