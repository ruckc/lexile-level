#!/usr/bin/env bash
# Downloads public-domain texts from Project Gutenberg listed in corpus/books.json
set -euo pipefail
cd "$(dirname "$0")/../corpus"; mkdir -p texts
for id in $(node -e 'for (const b of require("./books.json")) console.log(b.id)'); do
  f="texts/$id.txt"; [ -s "$f" ] && continue
  curl -sfL "https://gutenberg.pglaf.org/cache/epub/$id/pg$id.txt" -o "$f" || echo "failed $id"
  sleep 1
done
