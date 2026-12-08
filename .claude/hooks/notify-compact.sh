#!/usr/bin/env bash
# KIT-OWNED. PreCompact hook: reports a context compaction as a macOS notification
# and logs it to .claude/compact.log (local, gitignored).
input="$(cat)"
trigger="$(printf '%s' "$input" | sed -n 's/.*"trigger"[[:space:]]*:[[:space:]]*"\([a-z]*\)".*/\1/p')"
dir="${CLAUDE_PROJECT_DIR:-.}"
echo "$(date '+%Y-%m-%d %H:%M:%S') compact ${trigger:-unknown}" >> "$dir/.claude/compact.log" 2>/dev/null
if command -v osascript >/dev/null 2>&1; then
  osascript -e "display notification \"Context is being compacted (${trigger:-auto}).\" with title \"Claude Code\"" >/dev/null 2>&1
fi
exit 0
