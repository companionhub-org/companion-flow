# Reproducing the checks

Recorded Linux environment: Node.js 22.16.0, TypeScript 5.8.3, Python 3.13.5. Node.js 22+ is supported for local use; other platform checks are not a current physical qualification. TypeScript is pinned in package.json.

```sh
npm install --ignore-scripts
npm test
npm exec -- tsc -p research/g2/tsconfig.json
node --test --test-concurrency=4 $(find research -name '*.test.mjs' | sort)
npm pack --ignore-scripts --dry-run
```

Research CLI and the browser demo are included in the local npm archive. The npm private flag is intentional; no registry release is authorized. Historical reports document specific workloads; no fresh comparative performance measurements are claimed.
