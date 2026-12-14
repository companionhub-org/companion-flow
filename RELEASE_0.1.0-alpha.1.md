# Companion Flow 0.1.0-alpha.1 — first local alpha candidate

## Decision and scope

Feature freeze on the scalar v0.0.4 runtime. This is a usable local experimental package, not a public release approval. No new language feature, real I/O, IDE, compiler, VM, functions or collections. No independent engineering review was performed. The original computational model remains unchanged and broader than the implemented subset.

## Changes

- Fixed a reproduced negative-zero boundary inconsistency: an injection at `-0` could produce an in-memory timestamp of `-0`, while persisted canonical JSON replay reconstructed `0`. Normalize admitted timestamps, run horizons and response IDs. Canonical trace format remains `tstm-poc-4`; no schema or cost schedule change.
- CLI now exposes `--version`, documents help, rejects repeated `--until`. Existing commands preserved.
- Package `0.1.0-alpha.1`, ES module public entry point with declaration files and prebuilt JS; explicit npm file allowlist. Private and `UNLICENSED` until owner chooses a distribution license.
- Nine release tests: public entry/version/help, actual CLI output/error status/trace replay, authorized and denied effects, paths with spaces and bad input, independent reservoir reference, virtual companion example, negative-zero normalization, persisted effect replay and tampering rejection.
- Five executable `.flow` examples, English and Russian getting started, updated specs and CI matrix for Linux, Windows, macOS on Node 22/24. CI has not been run on remote systems. No network publication.

## Evidence from this environment

Linux x64, Node.js 22.16.0, npm 10.9.2, TypeScript 5.8.3. Baseline 73/73; final `npm test` 82/82; separate coverage run 82/82. Full logs in the source archive. Tests are evidence, not proof. Original conformance rows: 21 pass in limited slice, C20 partial, C08/C14 deferred. Two separately written scenario-specific JS oracles validate selected outputs and state, plus output tags for reservoir. Neither is a general competing implementation or a comparative performance study.

`node scripts/benchmark.mjs` measures 20 event admissions and dispatches updating one signal in a model with 100, 1000, or 5000 signals. Median of five runs after one warmup; excludes initial runtime construction and final trace serialization from timing. Trace size and fuel consumption are also reported. It exposes the scaling cost of full copying and snapshots, not a latency guarantee. Raw measurements: BENCHMARK_0.1.0-alpha.1.txt.

## Release checklist

| Gate | Status |
|---|---|
| Local build and regression suite | Passed (82 cases) |
| CLI examples / error exit / JSON trace round trip | Passed locally |
| Documentation and package contents | Prepared |
| Local offline tarball install and installed command/API | See PACKAGE_SMOKE_0.1.0-alpha.1.txt |
| Independent engineering and security review | Not performed |
| Windows, macOS and Node 24 verification | CI configured; not executed |
| Public license | Not chosen; marked UNLICENSED pending decision |
| GitHub/npm publication | Not performed; requires owner approval |

## Known limits

Trusted local code only. Logical budgets, not hard CPU/heap isolation. Cost schedule is coarse; full state snapshots and copying are expensive. No real effects, cancellation, timeout, crash recovery or hard real-time support. Replay checks consistency, not cryptographic authenticity. Older incompatible trace schemas are not migrated; no formal proof or established cross-platform determinism. No complete original P0 conformance, independent audit, established novelty or verified competitive advantage. Keep release scope small. Do not use it for physical robotic control or untrusted multi-tenant execution.
