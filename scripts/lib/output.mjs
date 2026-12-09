// KIT-OWNED. Shared helper for scripts/check.mjs and scripts/tickets.mjs.
const MAX_LINES = 40;
const MAX_CHARS = 4000;

const ANSI = /\x1b\[[0-9;?]*[A-Za-z]/g;
const INTERESTING = /(error|fail|✘|✗|×|assert|expected|received|exception|timed? ?out|not found|cannot|undefined is not|\bTS\d{3,5}\b)/i;
const LOCATION = /[\w./@-]+\.(?:[cm]?[jt]sx?|vue|svelte|json|css)[:(]\d+/;
// passing tests, stack frames from dependencies, the package manager's echo of the script command.
const NOISE = /^(\s*(✓|✔|√|PASS\b|at .*node_modules|at node:|at process\.|at new Promise|❯ .*node_modules)|> \S)/;

// Keeps the lines that explain a failure: error/location lines with one line of context each,
// then the last lines of the output (where most runners print their totals).
export function summarize(output) {
  const lines = output.replace(ANSI, '').split('\n').map((l) => l.replace(/\s+$/, ''));
  const keep = new Set();
  lines.forEach((l, i) => {
    if (!l.trim() || NOISE.test(l)) return;
    if (INTERESTING.test(l) || LOCATION.test(l)) {
      keep.add(i);
      if (lines[i + 1]?.trim() && !NOISE.test(lines[i + 1])) keep.add(i + 1);
    }
  });
  const picked = [];
  const seen = new Set();
  let last = -1;
  for (const i of [...keep].sort((a, b) => a - b)) {
    const key = lines[i].trim();
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(lines[i]);
    last = i;
    if (picked.length >= MAX_LINES) break;
  }
  // Totals printed after the last picked line.
  const tail = lines
    .map((l, i) => ({ l, i }))
    .filter(({ l, i }) => i > last && l.trim() && !NOISE.test(l))
    .slice(-6)
    .map(({ l }) => l);
  let text = [...picked, ...(tail.length ? ['…', ...tail] : [])].join('\n');
  if (text.length > MAX_CHARS) text = text.slice(0, MAX_CHARS) + '\n… (cut, see the log)';
  return text || lines.filter((l) => l.trim()).slice(-15).join('\n');
}

