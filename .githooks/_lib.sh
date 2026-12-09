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

# Runs "<pm> run <script>" if package.json defines it; skips silently before the walking skeleton exists.
# CI=true keeps test runners (e.g. Vitest) out of watch mode.
run_script() {
  [ -f package.json ] || return 0
  node -e "const s=require('./package.json').scripts||{}; process.exit(s['$1']?0:1)" 2>/dev/null || return 0
  echo "→ $PM run $1"
  CI=true "$PM" run "$1" || fail "$PM run $1 failed"
}

scan_secrets() {
  command -v gitleaks >/dev/null 2>&1 || fail "gitleaks is not installed: brew install gitleaks"
  echo "→ gitleaks (staged changes)"
  gitleaks git --pre-commit --staged --redact --no-banner || fail "gitleaks found possible secrets"
}
