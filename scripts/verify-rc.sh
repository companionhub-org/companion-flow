#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node -v; tsc -v; python3 -V
npm test
tsc -p research/g2/tsconfig.json
node --test --test-concurrency=4 $(find research -name '*.test.mjs' | sort)
node research/qualification/experiment.mjs
node research/release-rc/benchmark.mjs
node research/release-rc/native-contracts.mjs
node research/release-rc/web/build.mjs
cp research/release-rc/web/index.html index.html
