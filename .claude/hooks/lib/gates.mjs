// KIT-OWNED. Shared logic for approvals (gates) and protected paths.
// An approval is valid when .approvals/<gate>.sha256 exists and matches the
// current file hash. Any later change to the file invalidates it until the
// developer approves again.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';

export const GATES = {
  spec: 'spec.md',
  architecture: 'architecture.md',
  plan: 'backlog/PLAN.md',
};

// Paths agents may write BEFORE all gates are approved (planning documents only).
// Everything else (code, config, examples, scripts, package.json …) needs all gates.
export const PRE_GATE_WRITABLE = [
  /^[^/]+\.md$/, // root-level documents: brief, spec, architecture, decisions, assumptions …
  /^backlog\//,
  /^docs\//,
  /^design\//,
  /^\.env\.example$/,
];

// Paths only the developer changes: approvals and the safety machinery itself.
export const DEVELOPER_ONLY = [
  [/^\.approvals\//, 'Approvals are granted by the developer only (bash scripts/approve.sh <gate>).'],
  [/^scripts\/approve\.sh$/, 'approve.sh is maintained by the developer only.'],
  [/^\.claude\/settings(\.local)?\.json$/, 'Claude Code settings (permissions, hooks) are changed by the developer only.'],
  [/^\.claude\/hooks\//, 'Safety hooks are changed by the developer only.'],
  [/^\.claude\/readonly-paths$/, 'The list of read-only paths is maintained by the developer only.'],
  [/^\.githooks\//, 'Git hooks are changed by the developer only. Describe the change and ask the developer to apply it.'],
];

export function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export function gateState(projectDir, gate) {
  const doc = join(projectDir, GATES[gate]);
  const stamp = join(projectDir, '.approvals', `${gate}.sha256`);
  if (!existsSync(doc)) return { gate, ok: false, reason: `${GATES[gate]} missing` };
  if (!existsSync(stamp)) return { gate, ok: false, reason: 'not approved' };
  const approved = readFileSync(stamp, 'utf8').trim().split(/\s+/)[0];
  if (approved !== sha256File(doc)) {
    return { gate, ok: false, reason: `${GATES[gate]} changed after approval` };
  }
  return { gate, ok: true };
}

export function allGates(projectDir) {
  return Object.keys(GATES).map((g) => gateState(projectDir, g));
}

// .env, .env.local, .env.production.vercel … but not .env.example
export const ENV_FILE = /(^|[\\/])\.env(\.(?!example$)[\w.-]+)?$/;

// External folders the agents may read but never change (e.g. an existing app
// used as source). One absolute path per line in .claude/readonly-paths, ~ allowed.
export function readonlyPaths(projectDir) {
  const file = join(projectDir, '.claude', 'readonly-paths');
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .map((l) => l.replace(/#.*$/, '').trim())
    .filter(Boolean)
    .map((p) => resolve(p.replace(/^~(?=$|\/)/, homedir())));
}

export function isUnder(path, dir) {
  const p = resolve(path);
  return p === dir || p.startsWith(dir.endsWith(sep) ? dir : dir + sep);
}
