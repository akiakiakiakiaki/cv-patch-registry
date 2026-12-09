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
//
// Steps use package.json scripts: lint, typecheck, unit = "test:run" or else "test" (with CI=true),
// e2e = "test:e2e". A missing script is skipped. Full logs: .claude/runs/check-<step>.log.
// E2E runs automatically when the change touches paths listed in .claude/e2e-paths
// (one path prefix per line, project-owned) or, without that file, the defaults below.
// Exit code: 0 = GREEN, 1 = RED, 2 = usage error.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { summarize } from './lib/output.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const runs = join(root, '.claude', 'runs');
const DEFAULT_E2E_PATHS = [
  'src/app/', 'app/', 'src/components/', 'components/', 'src/i18n/', 'messages/', 'locales/',
  'e2e/', 'playwright.config', 'src/middleware', 'middleware.', 'src/proxy', 'proxy.',
];

function parseArgs(argv) {
  const o = { e2e: 'auto', only: null, base: 'main', all: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--e2e') o.e2e = 'yes';
    else if (a === '--no-e2e') o.e2e = 'no';
    else if (a === '--all') o.all = true;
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

for (const step of steps) {
  if (opts.only && !opts.only.includes(step.name)) continue;
  if (step.name === 'e2e' && !opts.only && !e2eReason) { report.push(`– e2e: skipped (no UI change; --e2e to force)`); continue; }
  if (!step.script) { report.push(`– ${step.name}: no script in package.json`); continue; }
  if (red && !opts.all) { report.push(`– ${step.name}: not run (earlier step failed)`); continue; }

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
