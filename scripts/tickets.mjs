#!/usr/bin/env node
// KIT-OWNED. Ticket overview without spending LLM tokens.
//   node scripts/tickets.mjs summary            gates + counts + next tickets
//   node scripts/tickets.mjs gates              check approvals
//   node scripts/tickets.mjs list [status]      tickets (optionally filtered)
//   node scripts/tickets.mjs next [--ids]       ready tickets (ready + dependencies done)
//   node scripts/tickets.mjs get <ID> [field]   frontmatter of one ticket
//   node scripts/tickets.mjs set <ID> <status>  set status
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { allGates } from '../.claude/hooks/lib/gates.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const backlog = join(root, 'backlog');
const STATUSES = ['draft', 'ready', 'in_progress', 'blocked', 'done'];
const PRIO = { P0: 0, P1: 1, P2: 2 };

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
    if (open) console.log(`\nUnconfirmed assumptions: ${open} (assumptions.md)`);
    break;
  }
  default:
    console.error('Unknown command. See the top of this file.');
    process.exit(1);
}
