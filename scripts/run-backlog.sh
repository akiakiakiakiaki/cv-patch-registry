#!/usr/bin/env bash
# KIT-OWNED. Unattended run: works through ready tickets one by one via `claude -p`.
# Uses your Claude subscription (login from `claude` or `claude setup-token`).
#
#   bash scripts/run-backlog.sh            # until no ready tickets are left
#   MAX_RUNS=5 bash scripts/run-backlog.sh
#
# ⚠️ Cost: if ANTHROPIC_API_KEY is set, `claude -p` ALWAYS uses the API key
#    (billed per token). This script therefore unsets the variable for its run.
# ⚠️ Quota: runs use the same Pro quota as the chat.
set -uo pipefail
cd "$(dirname "$0")/.."

MAX_RUNS="${MAX_RUNS:-20}"
WAIT_ON_LIMIT="${WAIT_ON_LIMIT:-900}"   # seconds to wait when a usage limit is hit
MAX_LIMIT_WAITS="${MAX_LIMIT_WAITS:-24}"
unset ANTHROPIC_API_KEY

mkdir -p .claude/runs
node scripts/tickets.mjs gates >/dev/null || { echo "Approvals incomplete:"; node scripts/tickets.mjs gates; exit 1; }

waits=0
for ((i = 1; i <= MAX_RUNS; i++)); do
  # A ticket left in_progress (e.g. by a usage limit) is resumed before the next ready one.
  next="$(node scripts/tickets.mjs list in_progress | awk 'NR==1{print $1}')"
  [ -n "$next" ] || next="$(node scripts/tickets.mjs next --ids | head -n1)"
  if [ -z "$next" ]; then echo "No ready tickets left."; break; fi

  echo "▶ [$i/$MAX_RUNS] $next"
  log=".claude/runs/$(date +%Y%m%d-%H%M%S)-$next.json"
  claude -p "/build $next" \
    --output-format json \
    --max-turns 120 \
    --permission-mode acceptEdits > "$log" 2>&1
  rc=$?

  if grep -qiE 'usage limit|rate limit|limit reached|limit will reset' "$log"; then
    waits=$((waits + 1))
    if [ "$waits" -gt "$MAX_LIMIT_WAITS" ]; then echo "Limit hit repeatedly, aborting."; break; fi
    echo "⏸ Limit reached, waiting ${WAIT_ON_LIMIT}s (attempt $waits/$MAX_LIMIT_WAITS)…"
    sleep "$WAIT_ON_LIMIT"
    i=$((i - 1))
    continue
  fi

  status="$(node scripts/tickets.mjs get "$next" status 2>/dev/null)"
  echo "  → $next: ${status:-unknown} (exit $rc, Log: $log)"
  if [ "$status" != "done" ]; then
    echo "Stop: $next is not 'done'. See questions.md and $log."
    break
  fi
done

echo
node scripts/tickets.mjs summary
