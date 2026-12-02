#!/usr/bin/env bash
# PreToolUse hook (Bash): before any `git push`, run the merchant console's
# tests and build. Exit 2 blocks the push and shows stderr to Claude.
set -uo pipefail

input="$(cat)"
command="$(printf '%s' "$input" | /usr/bin/python3 -c 'import json,sys; print(json.load(sys.stdin).get("tool_input",{}).get("command",""))' 2>/dev/null)"

# Only guard pushes: `git push`, `git -C dir push`, and pushes after && ; |
if ! printf '%s' "$command" | grep -Eq '(^|[;&|[:space:]])git([[:space:]]+-[Cc][[:space:]]+[^[:space:]]+)*[[:space:]]+push([[:space:]]|$)'; then
  exit 0
fi

repo_root="$(cd "$(dirname "$0")/../.." && pwd)"
app="$repo_root/build-battle/merchant-console"
logs="${TMPDIR:-/tmp}/pre-push-check"
mkdir -p "$logs"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

if ! (cd "$app" && npm test) >"$logs/test.log" 2>&1; then
  echo "Push blocked: tests failed (npm test in build-battle/merchant-console)." >&2
  echo "See the output: cat $logs/test.log" >&2
  tail -n 15 "$logs/test.log" >&2
  exit 2
fi

if ! (cd "$app" && npm run build) >"$logs/build.log" 2>&1; then
  echo "Push blocked: build failed (npm run build in build-battle/merchant-console)." >&2
  echo "See the output: cat $logs/build.log" >&2
  tail -n 15 "$logs/build.log" >&2
  exit 2
fi

echo "pre-push-check: tests and build passed" >&2
exit 0
