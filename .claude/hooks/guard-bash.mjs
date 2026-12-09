// KIT-OWNED. PreToolUse hook for Bash. Second line of defence next to the deny rules
// in settings.json (which only match the start of a command). Heuristic, not a sandbox.
import { homedir } from 'node:os';
import { relative } from 'node:path';
import { readonlyPaths } from './lib/gates.mjs';

const raw = await new Response(process.stdin).text();
const input = raw ? JSON.parse(raw) : {};
const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const fullCmd = (input.tool_input && input.tool_input.command) || '';

// Heredoc bodies fed to `cat` or `tee` are file content, not commands: a ticket or test that
// merely mentions `.env.local` or `.githooks` must not trip the rules. Bodies fed to anything
// else (node, python, sh …) are code and stay checked. The target path stays in the command line.
function stripDataHeredocs(text) {
  const lines = text.split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    out.push(line);
    const m = line.match(/<<-?\s*(['"]?)([A-Za-z_][\w-]*)\1/);
    if (!m) continue;
    const segment = line.slice(0, m.index).split(/[;&|(]/).pop();
    const rest = line.slice(m.index + m[0].length);
    if (!/^\s*(cat|tee)\b/.test(segment) || /\|/.test(rest)) continue; // `cat <<X | sh` is code
    let j = i + 1;
    while (j < lines.length && lines[j].replace(/^\t+/, '') !== m[2]) j++;
    if (j >= lines.length) { out.push(...lines.slice(i + 1)); break; } // unterminated: keep it checked
    out.push(lines[j]);
    i = j;
  }
  return out.join('\n');
}
const cmd = stripDataHeredocs(fullCmd);
// Same command with quoted strings emptied, so commit messages cannot trigger flag rules.
const bare = cmd.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, '""');

function block(msg) {
  process.stderr.write(`Blocked: ${msg}\n`);
  process.exit(2);
}

// Rules that hold for the whole command, whatever segment they sit in.
const rules = [
  [cmd, /\bgit\s+push\b/, 'no git push. Pushing is done by the developer.'],
  [cmd, /\bgit\s+(reset\s+--hard|rebase|filter-branch|filter-repo)\b/, 'history is not rewritten or discarded.'],
  [bare, /--no-verify\b/, 'git hooks are never skipped (--no-verify). Fix the reported problem instead.'],
  [bare, /\bgit\b[^;&|\n]*\b(commit|merge)\b[^;&|\n]*\s-(?!-)[a-zA-Z]*n[a-zA-Z]*(\s|$)/, 'git hooks are never skipped (-n). Fix the reported problem instead.'],
  [cmd, /core\.hooksPath/i, 'the git hooks path is configured by the developer only.'],
  [cmd, /drizzle-kit\s+push\b|\bdb:push\b/, 'no drizzle-kit push. Generate a migration with `pnpm db:generate`.'],
  [cmd, /(^|[\s\/'"=<])\.env(?!\.example)(\.[\w-]+)*(?=$|[\s'";|&)>])/, 'secret files (.env*) are not read or written by agents.'],
  [cmd, /(^|[;&|]\s*)(printenv|env)\s*($|[;&|])/, 'do not print environment variables (they may contain secrets).'],
  [cmd, /\brm\s+-[a-z]*r[a-z]*f?\s+(\/|~|\$HOME)(\s|$)/, 'deleting outside the project is blocked.'],
];
for (const [text, re, msg] of rules) if (re.test(text)) block(msg);

// Commands that (may) write files. Redirects to /dev/null and 2>&1 do not count.
const WRITES =
  /(^|[\s;&|(])(rm|mv|cp|ln|chmod|chown|touch|truncate|tee|install|rsync|dd|mkdir|rmdir|unlink|npm|pnpm|yarn|npx|bun)\b|\s-delete\b|\bsed\s+(-[a-zA-Z]*i|--in-place)|\bperl\s+-[a-zA-Z]*i|(^|[^0-9&>-])>{1,2}(?!&)\s*(?!\/dev\/null)\S|\bgit\b[^;&|\n]*\b(checkout|restore|reset|clean|stash|apply|am|merge|pull|switch|rm|mv|commit|add|init|config)\b/;

// Split into simple commands at ; && || | & and newlines, outside quotes.
function splitSegments(text) {
  const segs = [];
  let cur = '';
  let q = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      cur += c;
      if (c === '\\' && q === '"') { cur += text[++i] || ''; continue; }
      if (c === q) q = '';
      continue;
    }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === '\\') { cur += c + (text[++i] || ''); continue; }
    const isAmp = c === '&' && text[i + 1] !== '>' && text[i - 1] !== '>';
    if (c === ';' || c === '\n' || c === '|' || isAmp) {
      segs.push(cur);
      cur = '';
      if ((c === '|' || c === '&') && text[i + 1] === c) i++;
      continue;
    }
    cur += c;
  }
  segs.push(cur);
  return segs.map((x) => x.trim()).filter(Boolean);
}
// A segment with quoted arguments emptied. The command word keeps its text (a quoted
// "scripts/approve.sh" is still a call); leading VAR=value assignments are skipped for that.
function bareSegment(seg) {
  const m = seg.match(/^((?:\w+=(?:"(?:\\.|[^"\\])*"|'[^']*'|\S*)\s+)*)("(?:\\.|[^"\\])*"|'[^']*'|\S+)([\s\S]*)$/);
  if (!m) return seg;
  const word = m[2].replace(/^['"]|['"]$/g, '');
  return `${m[1]}${word}${m[3].replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, '""')}`;
}
// Plain read commands: naming a protected file, an approval or a live config there is fine.
const READ_CMD =
  /^(cat|head|tail|less|more|grep|egrep|fgrep|rg|ls|wc|file|stat|diff|cmp|echo|printf|sha256sum|shasum|md5|jq|tree|realpath|basename|dirname|test|\[)(\s|$)|^sed\s+-n\b|^find\b(?![\s\S]*\s-(delete|exec|execdir|ok|fprint))|^git\s+(log|show|diff|blame|status|grep|ls-files|ls-tree|rev-parse|cat-file|describe)\b/;
const isRead = (seg) => READ_CMD.test(seg.replace(/^(\w+=\S*\s+)*/, ''));

// Commands that can run hidden code (interpreters, command substitution, exec wrappers) are
// checked strictly: as a whole and including quoted text, with no per-segment leniency.
// Interpreter names count as command words only (outside quotes), so prose in a quoted
// argument does not make a command strict.
const SUBST = /\$\(|`|<\(/;
const INTERP =
  /(^|[\s;&|(])(bash|sh|zsh|dash|ksh|fish|node|python3?|perl|ruby|php|deno|bun|eval|exec|source|xargs|watch|parallel|sudo|su|env|nohup|timeout|time|command|builtin|make|just)\b|\s-exec(dir)?\b|(^|[\s;&|(])\.\s/;
const bareSegs = splitSegments(cmd).map(bareSegment);
const strict = SUBST.test(cmd) || bareSegs.some((s) => INTERP.test(s));
const segments = strict ? [cmd] : bareSegs;

// Approvals: running approve.sh or writing .approvals/ is the developer's job. Naming them in a
// read command, a commit message or written text is fine.
for (const seg of segments) {
  const named = /approve\.sh|\.approvals\b/.test(seg);
  if (named && (strict || !isRead(seg) || WRITES.test(seg))) block('approvals are granted by the developer only.');
}

// Live tests run against real services with the developer's credentials. Reading live configs is fine.
for (const seg of segments) {
  const text = seg;
  if (/\btest:live\b|vitest\.live\.config/.test(text) && (strict || !isRead(seg))) {
    block("live tests run against real services with the developer's credentials: the developer runs them. Ask in questions.md.");
  }
}

// A path may be read, but nothing may write there. A segment that names it and writes is blocked;
// a segment that names it without being a plain read (cd, VAR=…, a tool) taints the whole command,
// which is then blocked if it writes anywhere.
function guardPath(matches, msg) {
  if (strict) {
    // Interpreter code may write without any shell write word, so naming the path is enough.
    if (matches(cmd) && !/^\s*git\s+(add|commit)\b/.test(bare)) block(msg);
    return;
  }
  let taint = false;
  for (const seg of segments) {
    if (!matches(seg)) continue;
    if (/^git\s+(add|commit)\b/.test(seg)) continue;
    if (WRITES.test(seg)) block(msg);
    if (!isRead(seg)) taint = true;
  }
  if (taint && segments.some((s) => WRITES.test(s))) block(msg);
}

// Safety machinery inside the project: reading is fine, writing is the developer's job.
const PROTECTED = [/\.githooks\b/, /\.claude\/hooks\b/, /\.claude\/settings(\.local)?\.json/, /\.claude\/readonly-paths/];
guardPath(
  (t) => PROTECTED.some((re) => re.test(t)),
  'git hooks, Claude Code hooks/settings and readonly-paths are changed by the developer only. Describe the change instead.',
);

// Read-only external folders (.claude/readonly-paths): reading is fine, nothing that writes or runs scripts there.
const home = homedir();
for (const dir of readonlyPaths(projectDir)) {
  const forms = [dir, dir.startsWith(home) ? '~' + dir.slice(home.length) : null, relative(projectDir, dir)].filter(Boolean);
  guardPath(
    (t) => forms.some((f) => t.includes(f)),
    `${dir} is read-only for agents (.claude/readonly-paths): only read commands there (ls, cat, grep, git log/show/diff).`,
  );
}

process.exit(0);
