# Companion Flow

An experimental programming language for deterministic, event-driven programs. Flow lets developers inspect execution over logical time, replay traces, compare alternative program behavior and investigate regressions.

## Try it

Open `index.html` in a modern browser to explore the 16 interactive examples, edit a program, run it and compare it with a pinned baseline. No installation is needed for this local demo.

```flow
signal total = 0
event add(n)
on add(n) { total = total + n print(total) }
```

## Results

- 610 regression tests passed on Linux in the December 13, 2026 maintenance cycle (103 scalar + 507 research tests).
- RC2 live branching: 81.25% fewer dispatch transitions in the 32-alternative experiment (1,008 to 189).
- RC3 change audit: 41.1% fewer work units (3,792 to 2,232) and 1.45× median speedup in four synthetic models; correct repair proposals for all four seeded regressions, preserving the intended edits.

The earlier measurements apply to their specific workloads and versions, not general performance or automatic repair guarantees.

## Develop locally

Node.js 22+, Python 3 and TypeScript 5.8.3. See the [quickstart](docs/QUICKSTART.md), [developer guide](docs/DEVELOPER_GUIDE.md), [change audit](docs/CHANGE_AUDIT.md) and [RC3 results](docs/RC3_RESULTS.md).

```sh
npm install --ignore-scripts
npm test
```

Use the CLI with trusted local inputs; do not expose it as a public execution service. See [security](SECURITY.md) and [license](LICENSE).

[Reproducing the checks](REPRODUCIBILITY.md).
