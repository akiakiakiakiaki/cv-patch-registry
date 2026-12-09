#!/usr/bin/env node
// KIT-OWNED. Ticket overview without spending LLM tokens.
//   node scripts/tickets.mjs summary            gates + counts + next tickets
//   node scripts/tickets.mjs gates              check approvals
//   node scripts/tickets.mjs list [status]      tickets (optionally filtered)
//   node scripts/tickets.mjs next [--ids]       ready tickets (ready + dependencies done)
//   node scripts/tickets.mjs get <ID> [field]   frontmatter of one ticket
//   node scripts/tickets.mjs set <ID> <status>  set status
//
// /build bookkeeping (deterministic, so the orchestrator spends no tokens on it):
//   node scripts/tickets.mjs start <ID>          checks dependencies, creates the ticket branch from the
//                                                current branch, removes an old report, sets in_progress,
//                                                prints branch, base and model
//   node scripts/tickets.mjs round <ID>          before a FIX round or retry: removes the old report
//   node scripts/tickets.mjs report <ID>         validates .claude/runs/<ID>.md against git and prints
//                                                diff size, risky areas, new dependencies, review decision
//   node scripts/tickets.mjs finish <ID> [note]  on the base branch: merges --no-ff (hooks run), sets done,
//                                                adds the progress.md line, commits both; reports epic end
//   node scripts/tickets.mjs resume              state of tickets left in_progress (e.g. after a usage
//                                                limit) and the next step for each
import { readdirSync, readFileSync, writeFileSync, existsSync, rmSync, mkdirSync, appendFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allGates } from '../.claude/hooks/lib/gates.mjs';
import { summarize } from './lib/output.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const backlog = join(root, 'backlog');
const STATUSES = ['draft', 'ready', 'in_progress', 'blocked', 'done'];
const PRIO = { P0: 0, P1: 1, P2: 2 };
const runs = join(root, '.claude', 'runs');
const RISKY_AREAS = ['auth', 'db', 'security', 'api', 'infra'];
const TRIVIAL_MAX_LINES = 50;
const MODEL_LADDER = ['haiku', 'sonnet', 'opus'];
const NOT_COUNTED = [
  /(^|\/)(tests?|e2e|__tests__|__snapshots__)\//, /\.(test|spec)\.[cm]?[jt]sx?$/, /\.snap$/,
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock)$/, /(^|\/)(drizzle|migrations)\//,
  /^backlog\//, /^(progress|assumptions|questions|inbox)\.md$/,
];
const DEP_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

function parseFrontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return null;
  const data = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].replace(/\s+#.*$/, '').trim();
    if (v.startsWith('[') && v.endsWith(']')) {
      v = v.slice(1, -1).split(',').map((s) => s.trim()).filter(Boolean);
    } else if (v === 'true' || v === 'false') {
      v = v === 'true';
    }
    data[kv[1]] = v;
  }
  return data;
}

function loadTickets() {
  if (!existsSync(backlog)) return [];
  return readdirSync(backlog)
    .filter((f) => /^(T|CHG)-\d+.*\.md$/.test(f))
    .map((f) => {
      const file = join(backlog, f);
      const fm = parseFrontmatter(readFileSync(file, 'utf8')) || {};
      return { ...fm, file, fileName: f };
    })
    .filter((t) => t.id);
}

function nextTickets(tickets) {
  const done = new Set(tickets.filter((t) => t.status === 'done').map((t) => t.id));
  return tickets
    .filter((t) => t.status === 'ready')
    .filter((t) => (t.depends_on || []).every((d) => done.has(d)))
    .sort((a, b) => (PRIO[a.priority] ?? 9) - (PRIO[b.priority] ?? 9) || a.id.localeCompare(b.id, undefined, { numeric: true }));
}

function fmtGates() {
  return allGates(root).map((g) => `${g.ok ? '✔' : '✘'} ${g.gate}${g.ok ? '' : ` (${g.reason})`}`).join('\n');
}

function line(t) {
  return `${t.id.padEnd(8)} ${String(t.status).padEnd(11)} ${String(t.complexity || '-').padEnd(2)} ${String(t.priority || '-').padEnd(3)} ${t.title || ''}`;
}


function git(args, opts = {}) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim(), all: `${r.stdout || ''}\n${r.stderr || ''}` };
}
const currentBranch = () => git(['rev-parse', '--abbrev-ref', 'HEAD']).out;
const branchExists = (b) => git(['rev-parse', '--verify', '--quiet', `refs/heads/${b}`]).ok;
// True only when base contains a merge commit of the branch tip (a fresh branch without commits is not "merged").
function mergedInto(branch, base) {
  if (!branchExists(branch)) return false;
  const tip = git(['rev-parse', branch]).out;
  return git(['log', '--merges', '--format=%P', base]).out.split('\n').some((parents) => parents.split(' ').slice(1).includes(tip));
}

function find(id) {
  const t = tickets.find((x) => x.id === id);
  if (!t) { console.error(`Ticket ${id} not found`); process.exit(1); }
  return t;
}

function setStatus(t, status) {
  const text = readFileSync(t.file, 'utf8');
  writeFileSync(t.file, text.replace(/^(status:\s*)[^\s#]+/m, `$1${status}`));
}

// t/<ticket file name>; an existing branch t/<ID>-<other name> (named by hand or by an older kit) wins.
function branchFor(t) {
  const prefix = t.id.startsWith('CHG-') ? 'chg' : 't';
  const existing = git(['branch', '--list', '--format=%(refname:short)', `${prefix}/${t.id}-*`, `${prefix}/${t.id}`]).out.split('\n').filter(Boolean);
  if (existing.length === 1) return existing[0];
  return `${prefix}/${t.fileName.replace(/\.md$/, '')}`;
}

function pickModel(t) {
  let m = t.model && t.model !== 'auto' ? t.model : t.complexity === 'S' ? 'haiku' : 'sonnet';
  const areas = t.areas || [];
  if ((areas.includes('auth') || areas.includes('security')) && m === 'haiku') m = 'sonnet';
  return m;
}

const reportFile = (id) => join(runs, `${id}.md`);
const baseFile = (id) => join(runs, `${id}.base`);
// Marker written by "start" when every other ticket of the epic was already done: a follow-up ticket.
const followUpFile = (id) => join(runs, `${id}.follow-up`);
const baseOf = (id) => (existsSync(baseFile(id)) ? readFileSync(baseFile(id), 'utf8').trim() : null);

function uncommitted() {
  return git(['status', '--porcelain']).out.split('\n').filter(Boolean);
}

function depsAt(ref, path) {
  const r = git(['show', `${ref}:${path}`]);
  if (!r.ok) return new Set();
  try {
    const pkg = JSON.parse(r.out);
    return new Set(DEP_FIELDS.flatMap((f) => Object.keys(pkg[f] || {})));
  } catch { return new Set(); }
}

// Facts for the review decision, from git instead of the implementer's own words.
function analyse(t, base) {
  const branch = branchFor(t);
  const facts = { branch, base, branchExists: branchExists(branch), commits: 0, lines: 0, files: [], newDeps: [] };
  if (!facts.branchExists || !base) return facts;
  facts.commits = Number(git(['rev-list', '--count', `${base}..${branch}`]).out) || 0;
  const numstat = git(['diff', '--numstat', `${base}...${branch}`]).out.split('\n').filter(Boolean);
  for (const row of numstat) {
    const [add, del, path] = row.split('\t');
    facts.files.push(path);
    if (NOT_COUNTED.some((re) => re.test(path))) continue;
    facts.lines += (Number(add) || 0) + (Number(del) || 0);
  }
  for (const path of facts.files.filter((f) => /(^|\/)package\.json$/.test(f))) {
    const before = depsAt(git(['merge-base', base, branch]).out, path);
    for (const d of depsAt(branch, path)) if (!before.has(d)) facts.newDeps.push(`${d} (${path})`);
  }
  return facts;
}

function readReport(id) {
  const f = reportFile(id);
  if (!existsSync(f)) return { exists: false, result: null };
  const text = readFileSync(f, 'utf8');
  const m = text.match(/Result:?\**:?\s*\**\s*(DONE|BLOCKED|FAILED)/i);
  const placeholder = /report above|see (the )?summary/i.test(text);
  return { exists: true, result: m ? m[1].toUpperCase() : null, placeholder };
}

// One verdict the orchestrator can act on: DONE (go on to the review decision), BLOCKED, FAILED.
function verdict(t, base) {
  const rep = readReport(t.id);
  const facts = analyse(t, base);
  const problems = [];
  if (!rep.exists) problems.push('report file missing');
  else if (!rep.result) problems.push('report has no Result line');
  if (rep.placeholder) problems.push('report is a placeholder');
  if (rep.result === 'DONE' && !facts.branchExists) problems.push(`branch ${facts.branch} does not exist`);
  if (rep.result === 'DONE' && facts.branchExists && facts.commits === 0) problems.push(`no commits on ${facts.branch} ahead of ${base}`);
  let result = rep.result || 'FAILED';
  if (problems.length && result === 'DONE') result = 'FAILED';
  if (problems.length && !rep.result) result = 'FAILED';
  const risky = (t.areas || []).filter((a) => RISKY_AREAS.includes(a));
  const reasons = [];
  if (facts.lines >= TRIVIAL_MAX_LINES) reasons.push(`${facts.lines} changed lines (limit ${TRIVIAL_MAX_LINES})`);
  if (risky.length) reasons.push(`areas ${risky.join(', ')}`);
  if (facts.newDeps.length) reasons.push(`new dependencies: ${facts.newDeps.join(', ')}`);
  return { result, problems, facts, risky, review: reasons.length ? 'reviewer' : 'trivial', reasons };
}

function printVerdict(t, v) {
  console.log(`${t.id}: ${v.result}${v.problems.length ? ` (${v.problems.join('; ')})` : ''}`);
  console.log(`Branch: ${v.facts.branch} · base ${v.facts.base} · ${v.facts.commits} commit(s) · ${v.facts.lines} counted lines (tests, lockfiles, migrations, backlog excluded)`);
  if (v.result === 'DONE') {
    console.log(v.review === 'trivial'
      ? 'Review: trivial (no reviewer needed if the checks are green)'
      : `Review: reviewer subagent (${v.reasons.join('; ')})`);
  }
}

function epicDone(epic) {
  if (!epic) return false;
  const fresh = loadTickets().filter((x) => x.epic === epic);
  return fresh.length > 0 && fresh.every((x) => x.status === 'done');
}

const [cmd = 'summary', ...args] = process.argv.slice(2);
const tickets = loadTickets();

switch (cmd) {
  case 'gates':
    console.log(fmtGates());
    process.exit(allGates(root).every((g) => g.ok) ? 0 : 1);
  case 'list': {
    const f = args[0];
    tickets.filter((t) => !f || t.status === f).forEach((t) => console.log(line(t)));
    break;
  }
  case 'next': {
    const n = nextTickets(tickets);
    if (args.includes('--ids')) n.forEach((t) => console.log(t.id));
    else n.forEach((t) => console.log(line(t)));
    break;
  }
  case 'get': {
    const t = tickets.find((x) => x.id === args[0]);
    if (!t) { console.error(`Ticket ${args[0]} not found`); process.exit(1); }
    console.log(args[1] ? (Array.isArray(t[args[1]]) ? t[args[1]].join(',') : t[args[1]] ?? '') : JSON.stringify(t, null, 2));
    break;
  }
  case 'set': {
    const [id, status] = args;
    if (!STATUSES.includes(status)) { console.error(`Status must be one of ${STATUSES.join(', ')}`); process.exit(1); }
    const t = tickets.find((x) => x.id === id);
    if (!t) { console.error(`Ticket ${id} not found`); process.exit(1); }
    const text = readFileSync(t.file, 'utf8');
    const updated = text.replace(/^(status:\s*)[^\s#]+/m, `$1${status}`);
    writeFileSync(t.file, updated);
    console.log(`${id}: ${t.status} → ${status}`);
    break;
  }
  case 'start': {
    const t = find(args[0]);
    const done = new Set(tickets.filter((x) => x.status === 'done').map((x) => x.id));
    const missing = (t.depends_on || []).filter((d) => !done.has(d));
    if (missing.length) { console.error(`${t.id}: dependencies not done: ${missing.join(', ')}`); process.exit(1); }
    if (t.status === 'in_progress') { console.error(`${t.id} is already in_progress: use "resume" to see its state, "round" for a new attempt.`); process.exit(1); }
    if (t.status !== 'ready') { console.error(`${t.id} has status ${t.status}, expected ready.`); process.exit(1); }
    const base = currentBranch();
    if (/^(t|chg)\//.test(base)) { console.error(`Current branch ${base} is a ticket branch. Switch to the integration branch first.`); process.exit(1); }
    const branch = branchFor(t);
    if (!branchExists(branch)) {
      const r = git(['branch', branch, base]);
      if (!r.ok) { console.error(r.err); process.exit(1); }
    }
    mkdirSync(runs, { recursive: true });
    rmSync(reportFile(t.id), { force: true });
    writeFileSync(baseFile(t.id), base + '\n');
    const epicMates = tickets.filter((x) => t.epic && x.epic === t.epic && x.id !== t.id);
    const followUp = epicMates.length > 0 && epicMates.every((x) => x.status === 'done');
    if (followUp) writeFileSync(followUpFile(t.id), `${t.epic}\n`);
    else rmSync(followUpFile(t.id), { force: true });
    setStatus(t, 'in_progress');
    console.log(`${t.id}: ready → in_progress`);
    console.log(`Ticket: backlog/${t.fileName}`);
    console.log(`Branch: ${branch} (from ${base}; the implementer checks it out)`);
    console.log(`Base: ${base}`);
    console.log(`Model: ${pickModel(t)}${t.requires_approval ? ' · requires_approval: ask the developer first' : ''}`);
    const dirty = uncommitted().filter((l) => !l.endsWith(`backlog/${t.fileName}`));
    if (dirty.length) console.log(`Uncommitted changes in the working tree (not from this ticket? stop and report):\n  ${dirty.join('\n  ')}`);
    break;
  }
  case 'round': {
    const t = find(args[0]);
    rmSync(reportFile(t.id), { force: true });
    const cur = pickModel(t);
    const up = MODEL_LADDER[Math.min(MODEL_LADDER.indexOf(cur) + 1, MODEL_LADDER.length - 1)];
    console.log(`${t.id}: old report removed. Branch ${branchFor(t)}, base ${baseOf(t.id) || '(unknown)'}.`);
    console.log(`Model: ${cur} for a FIX round; ${up} for a retry after FAILED.`);
    break;
  }
  case 'report': {
    const t = find(args[0]);
    const base = baseOf(t.id) || currentBranch();
    const v = verdict(t, base);
    printVerdict(t, v);
    process.exit(v.result === 'DONE' ? 0 : 1);
  }
  case 'finish': {
    const t = find(args[0]);
    const note = args.slice(1).join(' ').trim();
    const base = baseOf(t.id) || currentBranch();
    if (currentBranch() !== base) { console.error(`Check out ${base} first (currently ${currentBranch()}).`); process.exit(1); }
    const v = verdict(t, base);
    const branch = branchFor(t);
    const alreadyMerged = mergedInto(branch, base);
    if (!alreadyMerged) {
      if (v.result !== 'DONE') { printVerdict(t, v); console.error('Not merged: the report is not DONE.'); process.exit(1); }
      // The status change from "start" is uncommitted; drop it so it cannot block the merge (set again below).
      git(['checkout', '--', `backlog/${t.fileName}`]);
      console.log(`→ git merge --no-ff ${branch} (git hooks run, this can take a few minutes)`);
      const m = git(['merge', '--no-ff', branch, '-m', `Merge branch '${branch}'`], { env: { ...process.env, CI: 'true', FORCE_COLOR: '0' } });
      if (!m.ok) {
        if (git(['rev-parse', '--verify', '--quiet', 'MERGE_HEAD']).ok) git(['merge', '--abort']);
        setStatus(t, 'in_progress');
        console.log(`✘ Merge failed, nothing merged. Ticket stays in_progress.\n${summarize(m.all).split('\n').map((l) => `    ${l}`).join('\n')}`);
        process.exit(1);
      }
    } else {
      console.log(`${branch} is already merged into ${base}; only the bookkeeping is done.`);
    }
    setStatus(t, 'done');
    const progress = join(root, 'progress.md');
    appendFileSync(progress, `- ${t.id} ${t.title || ''}${note ? `: ${note}` : ''}\n`);
    const c = git(['commit', '-m', `${t.id}: mark done`, '--', `backlog/${t.fileName}`, 'progress.md'], { env: { ...process.env, CI: 'true' } });
    if (!c.ok) {
      console.log(`✘ Merged, but the bookkeeping commit failed (status and progress.md are changed, not committed):\n${summarize(c.all)}`);
      process.exit(1);
    }
    rmSync(baseFile(t.id), { force: true });
    const followUp = existsSync(followUpFile(t.id));
    rmSync(followUpFile(t.id), { force: true });
    console.log(`✔ ${t.id} done (merged into ${base}, progress.md updated)`);
    if (epicDone(t.epic)) {
      console.log(followUp
        ? `Follow-up ticket in the already finished epic ${t.epic}: no new epic review (its own review decision covers the diff). Continue with the next ticket.`
        : `Epic ${t.epic} is complete: epic review (per effort profile), then stop and recommend /clear before the next epic.`);
    }
    break;
  }
  case 'resume': {
    const open = tickets.filter((t) => t.status === 'in_progress');
    if (!open.length) { console.log('No ticket is in_progress.'); break; }
    for (const t of open) {
      const base = baseOf(t.id) || currentBranch();
      const v = verdict(t, base);
      const merged = mergedInto(branchFor(t), base);
      let next;
      if (merged) next = `already merged: run "finish ${t.id}" (bookkeeping only)`;
      else if (v.result === 'DONE') next = `implemented: continue at the review decision (${v.review}), then "finish ${t.id}"`;
      else if (v.facts.commits > 0) next = `commits exist but no valid report: "round ${t.id}", implementer continues on the existing branch`;
      else next = `nothing implemented yet: "round ${t.id}", then the implementer`;
      console.log(`${t.id} (${t.title || ''})`);
      console.log(`  ${v.facts.branch}: ${v.facts.branchExists ? `${v.facts.commits} commit(s) ahead of ${base}` : 'no branch'} · report ${readReport(t.id).result || 'missing'}`);
      console.log(`  Next: ${next}`);
    }
    break;
  }
  case 'summary': {
    console.log('Approvals:\n' + fmtGates());
    const counts = Object.fromEntries(STATUSES.map((s) => [s, tickets.filter((t) => t.status === s).length]));
    console.log('\nTickets: ' + STATUSES.map((s) => `${s} ${counts[s]}`).join(' · '));
    const n = nextTickets(tickets).slice(0, 5);
    console.log('\nNext:' + (n.length ? '\n' + n.map(line).join('\n') : ' none'));
    const blocked = tickets.filter((t) => t.status === 'blocked');
    if (blocked.length) console.log('\nBlocked:\n' + blocked.map(line).join('\n'));
    const af = join(root, 'assumptions.md');
    const open = existsSync(af) ? (readFileSync(af, 'utf8').match(/^- \[ \]/gm) || []).length : 0;
    console.log(`\nUnconfirmed assumptions: ${open} (assumptions.md)`);
    break;
  }
  default:
    console.error('Unknown command. See the top of this file.');
    process.exit(1);
}
