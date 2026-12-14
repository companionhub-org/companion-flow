# Companion Flow v0.0.3 — Runtime Hardening

Status: experimental scalar language, not a security sandbox or public release candidate.

## Reproduce

Node 22.16.0, TypeScript 5.8.3 were used. From this directory:

```sh
npm install
npm test
node --experimental-test-coverage --test tests/*.test.mjs audit/conformance.test.mjs
node bin/flow.mjs examples/sensor.flow --until 5000 --verify
node bin/flow.mjs examples/solution.flow --until 20 --verify
```

The last command intentionally exits 1 with E_DIV_ZERO after printing `same-time timer`, `6`, `sample committed` and verifying replay. The last valid committed state is volume=5, solute=30, concentration=6; the future timer at 15 ms remains queued.

## Changes relative to v0.0.2

- Baseline 37/37 tests independently rerun in the current environment (not an independent reviewer). Six initial new regression tests failed against the old implementation, then passed after corrections. All 37 old tests are retained. Thirteen new tests now pass, including 300 seeded malformed-source cases, cumulative history limits, budget and reactive failure rollback, and an integration simulation.
- Closed structural IR validation before execution: exact node fields, scalar literals, recognized operators, declaration namespaces, identifiers, handler shapes, timer field types. Existing reference, arity and cycle checks are retained. Negative integral delays and zero repeat periods still fault at execution as specified by C16. This is not a static type checker.
- Canonical serialization rejects cycles, accessors, non-enumerable and symbolic properties, non-plain objects, sparse and decorated arrays. It bounds traversal depth, node count and serialized characters. Host injection validates dense data-property arrays without invoking ordinary getters. JS proxies and malicious host code are outside the trust model.
- Replay format `tstm-poc-3` includes finalState, including when a fault record falls back to a compact diagnostic. Replay checks program, limits, records, actions and final state by deterministic rerun. Prior v2 traces are deliberately rejected. This is consistency checking, not authenticity or cryptographic tamper protection.
- New configurable `programChars` (500000), `stateChars` (500000), `historyChars` (8000000) bound canonical UTF-16 character counts. History counts normal record payloads; one compact terminal diagnostic may exceed the normal quota. Driver actions are bounded indirectly by committed records plus a final fault. Fuel now charges copied memory/derived slots and queue items in addition to existing semantic operations. Static limits include 256 derives, 128-character identifiers, expression depth 64, nested timer depth 32, and evaluation depth 192. Canonical traversal max depth 128 and max nodes 2 million can reject otherwise structurally admissible data. Some maximum configured limits are capped; see source.
- No new general-purpose constructs. Existing scalar source syntax remains unchanged. `examples/solution.flow` adds a multi-event, same-time scheduling and failure demonstration with independently calculated expectations in H13.

## Verification

See TEST_RESULTS_0.0.3.txt and COVERAGE_0.0.3.txt for actual output. 50/50 tests passed. Runtime JS line coverage 98.36%, branch 88.89%; parser JS line coverage 100%, branch 92.78%. These are coverage metrics, not correctness proofs. No mutation test, external review, or cross-platform test was performed.

## Limits and release gate

Character budgets are not physical heap budgets. Temporary allocations, sorting, initialization, canonical traversal and host-side operations are not comprehensively charged by fuel; copying remains proportional to state size. No worker/process isolation or host time/memory enforcement. Do not run hostile programs in a privileged process. The only observable effect is buffered print. No effect request/response lifecycle, cancellation, timeout, or host capability protocol. No collections, functions, arbitrary loops, state machines, component instantiation, Studio, compiler or VM. Scientific novelty and comparative advantage are unproven; the simulation is an integration test, not a benchmark against another language.

Before an experimental release candidate: complete bounded resource policy and simulated effect request/response, run an independent code review and targeted stress tests, and test a comparable scenario against a reference implementation. Keep the scalar subset rather than expanding features. Historical specification files and audit artifacts remain as design history; this release note describes actual changes and supersedes older implementation-status claims.
