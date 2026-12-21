#!/bin/sh
# Rebuild the Butterchurn fork and copy its bundle into vendor/.
set -eu
FORK="${BUTTERCHURN_FORK:-$HOME/git/github/butterchurn}"
cd "$(dirname "$0")/.."
(cd "$FORK" && pnpm dev-build)
cp "$FORK/dist/butterchurn.js" vendor/butterchurn.js
{
  echo "branch: $(git -C "$FORK" branch --show-current)"
  echo "commit: $(git -C "$FORK" rev-parse HEAD)"
  if [ -n "$(git -C "$FORK" status --porcelain)" ]; then echo "dirty: yes"; fi
} > vendor/VERSION
cat vendor/VERSION
