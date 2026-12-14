# Companion Flow v0.0.4 — Runtime Completion (experimental scalar scope)

## Baseline and changes

The v0.0.3 archive was unpacked and its source compiled. Its 50 existing tests passed before modification. All 50 are retained. v0.0.4 adds 23 tests (19 effect/resource cases, 4 stress/scenario checks). Scope is deliberately scalar: no general functions, collections, arbitrary loops, machines, Studio, VM, or compiler.

- A minimal simulated effect protocol implements C10, C11, C17 and C24 within the scalar slice. `request capability(payload) then reply` stages a request; a successful transaction publishes the ordered batch in its journal. A denied request faults with E_CAPABILITY. Grants are explicit, immutable-by-copy, typed scalar constraints. Pending request IDs share the scheduler sequence counter. A host response is logged, queues a result and marks the request responded atomically. The result consumes the request before its handler runs; duplicate/invalid responses reject without mutation. No real I/O or callbacks are introduced.
- New source syntax and CLI `--host SCRIPT.json` support reproducible simulated host inputs. `examples/calibration.flow` and its host script run through real parser, runtime and CLI. `request` and `then` are newly reserved keywords.
- New deterministic caps on pending effect count and encoded output length, incremental staging caps for values/queue/pending, explicit driver action history limits, coarse size-based fuel charging and boundary fuel costs. Existing diagnostic, time, depth, state and journal limits retained. This is a versioned logical budget, not full resource containment.
- Trace `tstm-poc-4` includes grants and response actions; replay rejects malformed actions and mismatched versions/programs. It can also compare independently expected grants supplied by the caller. It never calls an external service. Replay is consistency verification, not cryptographic authenticity. Old traces are not migrated.
- Updated actual language and runtime references, conformance matrix, roadmap and agent instructions. The original computational model remains the long-term design baseline; historical reports remain for provenance.

## Local verification

Node.js 22.16.0, TypeScript 5.8.3, Linux environment. `npm test`: 73/73 pass. Coverage run: 73/73 pass; compiled runtime lines 98.68%, branches 92.50%; parser lines 100%, branches 94.00%. Raw output is in TEST_RESULTS_0.0.4.txt and COVERAGE_0.0.4.txt. Coverage is not a proof. The new seeded test compares 100 simulated-response schedules to an independently sorted expected order; stress tests exercise 64 pending requests and 64 responses, the microstep cap, and 10,000 repeated pairs of no-op driver calls. The fixed calibration scenario matches a small separately written JavaScript oracle for output and state. That oracle is not a general competing runtime or a performance/expressiveness comparison. External engineering review is still required. A local offline npm pack/install smoke test in a clean temporary directory also passed: the installed flow command ran the calibration example and verified replay. See PACKAGE_SMOKE_0.0.4.txt. This is not a registry publication or a registry installation test.

```sh
npm test
node --experimental-test-coverage --test tests/*.test.mjs audit/conformance.test.mjs
node bin/flow.mjs examples/calibration.flow --host examples/calibration.host.json --verify
```

Expected standard output:

```text
calibration requested
true
3
23
```

`Replay verified` is written to stderr. The fixture requests calibration at t=5, accepts a host result (23) scheduled at t=8, and prints the corrected value at t=10. The request ID is 2 because two timers were registered before it. Without the host script, the request at t=5 faults with E_CAPABILITY; no request or staged print is published, and the CLI exits 1. The entire example is virtual; no physical measurement is made.

## Remaining limitations and release decision

21 of the original 24 conformance rows have passing evidence in the slice; C20 remains partial (logical accounting only); C08 and C14 are deferred (functions, collections). This is not complete original P0 conformance. No physical process heap/time limit, malicious-host containment, fully metered CPU cost, crash recovery, cancellation or timeout, live effects, cross-platform verification, independent engineering audit, formal proof, first-divergence location or verified scientific novelty. Full state copying and trace snapshots remain expensive; extreme traces may hit canonical traversal limits. The CLI trusts local host files. Real I/O and robotic use are out of scope.

The next target is a restricted v0.1.0-alpha.1 after targeted independent validation, final package checks, documentation and license/publishing decisions. Keep the scalar feature set frozen. The package is private; public npm/GitHub release is not performed. No delivery date or percentage of completion is claimed.
