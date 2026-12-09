#!/usr/bin/env bash
# Fetches the mi-common-libs submodule on Vercel, where submodules of private repos are not cloned.
# Pinned commit: `git ls-tree HEAD <dir>` (gitlink only), fallback file `mi-libs.ref` (40 or 64 hex chars).
# Needs MI_LIBS_GITHUB_TOKEN (fine-grained PAT, Contents: read). The token is never printed.
# Optional: MI_LIBS_REPO_URL (clone URL; default: URL from .gitmodules, https only; file:// only via MI_LIBS_REPO_URL),
# MI_LIBS_DIR (relative path; unset or empty: the lib submodule path from .gitmodules, else libs/mi-common-libs).
# Constraint: the .gitmodules entry is found by its `path` value, which must equal MI_LIBS_DIR.
# Safety: an existing $DIR is removed only if it is empty or equals the path recorded in .gitmodules for the lib submodule.
# A symlinked $DIR or parent folder, or a parent resolving outside the repo root, is refused (MI_LIBS_DIR_UNSAFE).
# Never put credentials in MI_LIBS_REPO_URL (redaction masks only the token).
set -euo pipefail

# lib_path: prints the path of the lib submodule in .gitmodules (URL basename mi-common-libs, or URL equal
# to MI_LIBS_REPO_URL); prints nothing when there is no such entry. Used for the default and for the removal guard.
lib_path() {
  [ -f .gitmodules ] || return 0
  local K V U W
  W="${MI_LIBS_REPO_URL:-}"
  W="${W%/}"
  W="${W%.git}"
  while read -r K V; do
    U=$(git config -f .gitmodules --get "${K%.path}.url" 2>/dev/null || true)
    U="${U%/}"
    U="${U%.git}"
    if [ "${U##*/}" = "mi-common-libs" ] || { [ -n "$W" ] && [ "$U" = "$W" ]; }; then
      printf '%s' "$V"
      return 0
    fi
  done < <(git config -f .gitmodules --get-regexp '^submodule\..*\.path$' 2>/dev/null || true)
  return 0
}

DIR="${MI_LIBS_DIR:-}"
if [ -z "$DIR" ]; then
  DIR=$(lib_path)
fi
DIR="${DIR:-libs/mi-common-libs}"
case "$DIR" in
  "" | . | / | /* | .. | ../* | */.. | */../* | ./ | */)
    echo "MI_LIBS_DIR_INVALID: MI_LIBS_DIR must be a relative path without '..' (got '$DIR')." >&2
    exit 1
    ;;
esac

if [ -z "${MI_LIBS_GITHUB_TOKEN:-}" ]; then
  echo "MI_LIBS_TOKEN_MISSING: set MI_LIBS_GITHUB_TOKEN (fine-grained PAT with Contents: read for the lib repo)." >&2
  exit 1
fi

URL="${MI_LIBS_REPO_URL:-}"
if [ -z "$URL" ] && [ -f .gitmodules ]; then
  KEY=$(git config -f .gitmodules --get-regexp '^submodule\..*\.path$' 2>/dev/null | awk -v d="$DIR" '$2 == d { print $1; exit }' || true)
  if [ -n "$KEY" ]; then
    URL=$(git config -f .gitmodules --get "${KEY%.path}.url" 2>/dev/null || true)
    case "$URL" in
      https://*) ;;
      "") ;;
      *)
        echo "MI_LIBS_URL_INVALID: the URL in .gitmodules must start with https://." >&2
        exit 1
        ;;
    esac
  fi
fi
if [ -z "$URL" ]; then
  echo "MI_LIBS_URL_MISSING: set MI_LIBS_REPO_URL or provide the URL in .gitmodules." >&2
  exit 1
fi
case "$URL" in
  https://*) ;;
  file://*)
    if [ -z "${MI_LIBS_REPO_URL:-}" ]; then
      echo "MI_LIBS_URL_INVALID: file:// URLs are only allowed via MI_LIBS_REPO_URL." >&2
      exit 1
    fi
    ;;
  *)
    echo "MI_LIBS_URL_INVALID: the repository URL must start with https://." >&2
    exit 1
    ;;
esac

REF=""
LINE=$(git ls-tree HEAD -- "$DIR" 2>/dev/null || true)
if [ -n "$LINE" ]; then
  # format: <mode> <type> <sha>\t<path>
  read -r MODE TYPE SHA _ <<<"$LINE"
  if [ "$MODE" = "160000" ] && [ "$TYPE" = "commit" ]; then
    REF="$SHA"
  fi
fi
if [ -z "$REF" ] && [ -f mi-libs.ref ]; then
  REF=$(tr -d ' \t\r\n' <mi-libs.ref)
fi
if [ -z "$REF" ]; then
  echo "MI_LIBS_REF_MISSING: no submodule commit in HEAD and no mi-libs.ref." >&2
  exit 1
fi
if ! [[ "$REF" =~ ^([0-9a-f]{40}|[0-9a-f]{64})$ ]]; then
  echo "MI_LIBS_REF_INVALID: the pinned commit must be 40 or 64 lowercase hex characters." >&2
  exit 1
fi

# Credential only via environment-based git config (never in arguments or URL).
AUTH=$(printf 'x-access-token:%s' "$MI_LIBS_GITHUB_TOKEN" | base64 | tr -d '\n')
if [ -z "$AUTH" ]; then
  echo "MI_LIBS_AUTH_FAILED: could not build the authorization header." >&2
  exit 1
fi
# Scope the header to the repo host and never follow redirects, so the token cannot reach another host.
HOSTPART="${URL#*://}"
HOSTPART="${HOSTPART%%/*}"
HOSTPART="${HOSTPART##*@}"
HOSTPART="${HOSTPART:-localhost}"
export GIT_CONFIG_COUNT=2
export GIT_CONFIG_KEY_0="http.https://${HOSTPART}/.extraHeader"
export GIT_CONFIG_VALUE_0="Authorization: Basic $AUTH"
export GIT_CONFIG_KEY_1="http.followRedirects"
export GIT_CONFIG_VALUE_1="false"
export GIT_TERMINAL_PROMPT=0

redact() {
  local s="$1"
  s="${s//"$MI_LIBS_GITHUB_TOKEN"/***}"
  s="${s//"$AUTH"/***}"
  printf '%s' "$s"
}

# stage <name> <git args...>: runs git in $DIR, prints the failing stage and redacted stderr on failure.
stage() {
  local name="$1" err
  shift
  if ! err=$(git -C "$DIR" "$@" 2>&1 >/dev/null); then
    echo "MI_LIBS_FETCH_FAILED: stage '$name' failed for commit $REF (check token scope, expiry and repository URL)." >&2
    redact "$err" >&2
    echo >&2
    exit 1
  fi
}

# Symlink guard: $DIR and every existing parent below the repo root must be real directories, and the
# physical parent must lie inside the repo root. Runs before anything touches $DIR.
unsafe_dir() {
  echo "MI_LIBS_DIR_UNSAFE: $1 Nothing was touched." >&2
  exit 1
}
REPO_ROOT=$(pwd -P)
ACC=""
OLD_IFS="$IFS"
IFS=/
for PART in $DIR; do
  IFS="$OLD_IFS"
  case "$PART" in "" | .) continue ;; esac
  ACC="${ACC:+$ACC/}$PART"
  if [ -L "$ACC" ]; then
    unsafe_dir "refusing '$DIR': '$ACC' is a symbolic link."
  fi
  IFS=/
done
IFS="$OLD_IFS"
ANC=$(dirname -- "$DIR")
while [ ! -d "$ANC" ]; do
  ANC=$(dirname -- "$ANC")
done
PHYS=$(cd -- "$ANC" && pwd -P)
case "$PHYS/" in
  "$REPO_ROOT"/*) ;;
  *) unsafe_dir "refusing '$DIR': its parent resolves outside the repository." ;;
esac

# Remove only the expected directory: an empty one, or the lib submodule path recorded in .gitmodules.
if [ -e "$DIR" ] || [ -L "$DIR" ]; then
  if [ -d "$DIR" ] && [ ! -L "$DIR" ] && [ -z "$(ls -A -- "$DIR")" ]; then
    rmdir -- "$DIR"
  else
    if [ "$(lib_path)" != "$DIR" ]; then
      echo "MI_LIBS_DIR_UNSAFE: refusing to remove '$DIR': it is not the lib submodule path recorded in .gitmodules. Nothing was removed." >&2
      exit 1
    fi
    rm -rf -- "$DIR"
  fi
fi
mkdir -p -- "$DIR"
stage init init -q
stage remote remote add origin "$URL"
stage fetch fetch -q --depth 1 origin "$REF"
stage checkout checkout -q FETCH_HEAD

echo "mi-common-libs checked out at $REF in $DIR"
