#!/usr/bin/env bash
# KIT-OWNED. Approval by the developer. Agents must not run this script
# (deny rule + hook). Stores the hash of the approved document; any later
# change to the document invalidates the approval.
#
#   bash scripts/approve.sh spec | architecture | plan
#   bash scripts/approve.sh status
#   bash scripts/approve.sh revoke <gate>
set -euo pipefail
cd "$(dirname "$0")/.."

doc_for() {
  case "$1" in
    spec) echo "spec.md" ;;
    architecture) echo "architecture.md" ;;
    plan) echo "backlog/PLAN.md" ;;
    *) return 1 ;;
  esac
}

yes_answer() {
  case "$1" in
    y|Y|yes|Yes|j|J|ja|Ja) return 0 ;;
    *) return 1 ;;
  esac
}

cmd="${1:-status}"

if [ "$cmd" = "status" ]; then
  node scripts/tickets.mjs gates || true
  exit 0
fi

if [ "$cmd" = "revoke" ]; then
  gate="${2:?gate missing}"
  rm -f ".approvals/$gate.sha256"
  echo "Approval '$gate' revoked."
  exit 0
fi

gate="$cmd"
doc="$(doc_for "$gate")" || { echo "Unknown gate: $gate (spec | architecture | plan)"; exit 1; }
[ -f "$doc" ] || { echo "$doc does not exist yet."; exit 1; }

if [ ! -t 0 ]; then
  echo "Approvals only in an interactive terminal." >&2
  exit 1
fi

echo "Approval for: $doc"
if git rev-parse --git-dir >/dev/null 2>&1; then
  git --no-pager diff --stat -- "$doc" || true
fi
if [ -f questions.md ] && awk '/^```/{f=!f; next} !f && /^(Answer|Antwort):[[:space:]]*$/{found=1} END{exit !found}' questions.md; then
  echo "Note: questions.md contains unanswered questions."
fi
read -r -p "Document reviewed, approve it? [y/N] " answer
yes_answer "$answer" || { echo "Cancelled."; exit 1; }

mkdir -p .approvals
shasum -a 256 "$doc" | awk '{print $1}' > ".approvals/$gate.sha256"
echo "$(date '+%Y-%m-%d %H:%M') $gate $(cat ".approvals/$gate.sha256")" >> .approvals/log.txt
echo "✔ '$gate' approved."

# Approving the architecture is the moment to accept the proposed ADRs.
# decisions.md is not hashed, so this does not affect any approval.
if [ "$gate" = "architecture" ] && [ -f decisions.md ]; then
  proposed="$(grep -cE '^- \*\*Status:\*\*[[:space:]]*proposed\b' decisions.md || true)"
  if [ "${proposed:-0}" -gt 0 ]; then
    read -r -p "Mark $proposed proposed ADR(s) in decisions.md as accepted? [y/N] " answer
    if yes_answer "$answer"; then
      perl -pi -e 's/^(- \*\*Status:\*\*\s*)proposed\b/${1}accepted/' decisions.md
      echo "✔ $proposed ADR(s) accepted."
    fi
  fi
fi
