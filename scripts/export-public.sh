#!/usr/bin/env bash
# Export the committed tree (HEAD) without history for publishing, then scan it
# for internal references. Never creates repositories or pushes.
set -euo pipefail

if [ "$#" -ne 1 ]; then
  echo "Usage: scripts/export-public.sh <target-dir>" >&2
  exit 2
fi

target=$1
if [ -e "$target" ] && [ ! -d "$target" ]; then
  echo "Refusing to export: $target is not a directory." >&2
  exit 1
fi
if [ -d "$target" ] && [ -n "$(ls -A "$target")" ]; then
  echo "Refusing to export: $target is not empty." >&2
  exit 1
fi

repo_root=$(git rev-parse --show-toplevel)
commit=$(git -C "$repo_root" rev-parse --short HEAD)
mkdir -p "$target"
git -C "$repo_root" archive --format=tar HEAD -- . \
  ':(exclude)docs/superpowers' \
  ':(exclude).superpowers' \
  ':(exclude).agent-tmp' |
  tar -x -C "$target"

# Bracketed letters keep this line from matching its own pattern.
pattern='target[.]com|target[-]corp|tap[c]tl|\bTSM\b|blo[s]som|iwtech2el[e]vate|roos[e]velt|hiaw[a]tha'
set +e
matches=$(grep -rniE "$pattern" "$target")
status=$?
set -e

case $status in
  0)
    echo "Internal references found in the export of $commit:" >&2
    echo "$matches" >&2
    exit 1
    ;;
  1)
    echo "Exported $commit to $target; the scan found no internal references."
    ;;
  *)
    echo "Scan failed (grep exit status $status)." >&2
    exit 2
    ;;
esac
