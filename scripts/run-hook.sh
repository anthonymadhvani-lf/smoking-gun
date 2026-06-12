#!/bin/sh
# Wrapper so the hook works even when bun isn't on the hook's PATH.
BUN="$HOME/.bun/bin/bun"
if [ ! -x "$BUN" ]; then
  BUN=$(command -v bun) || exit 0
fi
exec "$BUN" "$(dirname "$0")/smoking-gun-hook.ts" >/dev/null 2>&1
