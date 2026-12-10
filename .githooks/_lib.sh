# Shared helpers for the git hooks (sourced, not a hook itself).
# Project-owned: seeded by agent-kit, changed by the developer only (agents are blocked).

# Repository root and the Node version from .nvmrc (project helper from before the kit).
. "$(git rev-parse --show-toplevel)/.githooks/lib/use-node.sh"

# Package manager from the lockfile (pnpm by default; npm for adopted projects that still use it).
if [ -f pnpm-lock.yaml ]; then PM=pnpm
elif [ -f package-lock.json ]; then PM=npm
else PM=pnpm
fi

# Git GUIs (e.g. VS Code) may start hooks without your shell PATH: load nvm if needed.
if ! command -v "$PM" >/dev/null 2>&1 && [ -s "$HOME/.nvm/nvm.sh" ]; then
  . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
fi

fail() {
  echo "✘ $1" >&2
  echo "  Fix the problem and try again. Never skip hooks (--no-verify)." >&2
  exit 1
}

# Verified states: after a green step the hooks (and scripts/check.mjs) note the git tree hash of
# the checked files in .git/kit-verified. pre-push skips a step that is already green for exactly
# the tree being pushed; any changed file gives a new hash, so nothing is skipped by mistake.
# Not covered by the hash: environment values and installed dependencies outside the repository.
VERIFIED_FILE="$(git rev-parse --git-path kit-verified)"

# Tree hash of the working tree as the checks see it: tracked and untracked files, .gitignore respected.
worktree_tree() {
  tmp="$(git rev-parse --git-path kit-index.tmp)"
  rm -f "$tmp"
  GIT_INDEX_FILE="$tmp" git read-tree HEAD 2>/dev/null
  GIT_INDEX_FILE="$tmp" git add -A >/dev/null 2>&1 && GIT_INDEX_FILE="$tmp" git write-tree
  rm -f "$tmp"
}

# Step name used in the record: unit tests have one name whatever the script is called.
step_key() {
  case "$1" in test|test:run) echo unit ;; test:e2e) echo e2e ;; *) echo "$1" ;; esac
}

mark_verified() { # <tree> <script>
  [ -n "$1" ] || return 0
  echo "$1 $(step_key "$2")" >> "$VERIFIED_FILE"
  tail -n 500 "$VERIFIED_FILE" > "$VERIFIED_FILE.tmp" && mv "$VERIFIED_FILE.tmp" "$VERIFIED_FILE"
}

# True when the step is already green for every tree in $PUSH_TREES (pre-push), or else for the
# current working tree (pre-commit, pre-merge-commit: e.g. a merge whose result was checked before).
already_verified() { # <script>
  [ -f "$VERIFIED_FILE" ] || return 1
  key="$(step_key "$1")"
  trees="${PUSH_TREES:-$(worktree_tree)}"
  [ -n "$trees" ] || return 1
  for t in $trees; do grep -qx "$t $key" "$VERIFIED_FILE" || return 1; done
  return 0
}

has_script() {
  [ -f package.json ] && node -e "const s=require('./package.json').scripts||{}; process.exit(s['$1']?0:1)" 2>/dev/null
}

# Runs "<pm> run <script>" if package.json defines it; skips silently before the walking skeleton exists.
# CI=true keeps test runners (e.g. Vitest) out of watch mode.
run_script() {
  has_script "$1" || return 0
  if already_verified "$1"; then echo "✔ $PM run $1: already green for this state (skipped)"; return 0; fi
  tree="$(worktree_tree)"
  echo "→ $PM run $1"
  CI=true "$PM" run "$1" || fail "$PM run $1 failed"
  mark_verified "$tree" "$1"
}

# Unit/component tests: "test:run" if defined (one-off run), otherwise "test".
run_unit() {
  if has_script test:run; then run_script test:run; else run_script test; fi
}

# Browser tests against a fresh production build: the build runs only when the E2E tests run.
run_e2e() {
  has_script test:e2e || return 0
  if already_verified test:e2e; then echo "✔ $PM run test:e2e: already green for this state (skipped, build too)"; return 0; fi
  tree="$(worktree_tree)"
  if has_script build; then
    echo "→ $PM run build"
    CI=true "$PM" run build || fail "$PM run build failed"
  fi
  echo "→ $PM run test:e2e"
  CI=true "$PM" run test:e2e || fail "$PM run test:e2e failed"
  mark_verified "$tree" build
  mark_verified "$tree" test:e2e
}

# For pre-push: the trees of the commits being pushed, read from the hook's stdin.
read_push_trees() {
  PUSH_TREES=""
  while read -r _local_ref local_sha _remote_ref _remote_sha; do
    case "$local_sha" in *[!0]*) PUSH_TREES="$PUSH_TREES $(git rev-parse "$local_sha^{tree}")" ;; esac
  done
  export PUSH_TREES
}

scan_secrets() {
  command -v gitleaks >/dev/null 2>&1 || fail "gitleaks is not installed: brew install gitleaks"
  echo "→ gitleaks (staged changes)"
  gitleaks git --pre-commit --staged --redact --no-banner || fail "gitleaks found possible secrets"
}
