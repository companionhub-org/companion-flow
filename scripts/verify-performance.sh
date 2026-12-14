#!/usr/bin/env bash
set -euo pipefail
if [ "$#" -ne 1 ]; then echo 'Usage: bash scripts/verify-performance.sh /path/to/unmodified/Companion-Flow-RC1' >&2; exit 2; fi
base="$(cd "$1" && pwd)"
cd "$(dirname "$0")/.."
# Hash-check before benchmark; no mutation of baseline.
(cd "$base"; if command -v sha256sum >/dev/null; then sha256sum -c SHA256SUMS.txt >/dev/null; else shasum -a 256 -c SHA256SUMS.txt >/dev/null; fi)
tsc -p research/g2/tsconfig.json
node research/performance/benchmark.mjs "$base"
