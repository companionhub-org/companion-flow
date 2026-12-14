# Conformance matrix — tstm-poc-4

The computational model defines C01–C24. Tests in `tests/` and `audit/conformance.test.mjs` are evidence for the limited scalar IR, not full P0 conformance or proof. The following status reflects a local run using Node.js 22.16.0 and TypeScript 5.8.3.

| ID | Status | Evidence / missing work |
|---|---|---|
| C01 | Slice pass | Diamond graph; consistent committed values and single transition |
| C02 | Slice pass | Buffered [40,60] read-your-writes |
| C03 | Slice pass | Shared working state and handler order |
| C04 | Slice pass | Rollback, output/event discard, prior queue retained, fuel/IDs not refunded |
| C05 | Slice pass | Nested event dispatches after current commit |
| C06 | Slice pass | Same-time timers precede nested event |
| C07 | Slice pass | Cycle detected even in inactive branch |
| C08 | Not implemented | Named functions and transitive purity checks |
| C09 | Slice pass | Zero-time loop stops at microstep limit |
| C10 | Slice pass | Staged request and output discarded on fault |
| C11 | Slice pass | Default deny, explicit scalar grants, E_CAPABILITY |
| C12 | Slice pass | Independent normalized traces and replay |
| C13 | Slice pass | Changed program, record or action rejected; mismatch location missing |
| C14 | Not implemented | Immutable list values |
| C15 | Slice pass | Horizon boundary and due timer |
| C16 | Slice pass | Invalid delay/period fault |
| C17 | Slice pass | Duplicate responses rejected atomically |
| C18 | Slice pass | Fixed-rate repeat times |
| C19 | Slice pass | Conservative conditional dependencies |
| C20 | Partial | Rollback on journal/output/state limits; bounded compact diagnostic, logical accounting only |
| C21 | Slice pass | Current timestamp increments microstep |
| C22 | Slice pass | Past input rejection leaves state and trace unchanged |
| C23 | Slice pass | Idle clock advances without fake event |
| C24 | Slice pass | Committed request consumed on faulting result handler |

Current alpha candidate evidence: 101 local runner cases pass (94 alpha.2 cases retained, with version expectation updated, plus 7 targeted regressions). The independent alpha.2 review reported 94/94 and additional oracle checks; its supplied script was rerun locally on alpha.3 with only the CLI bug expectation updated. 21 slice-pass rows, one partial (C20), two excluded/not implemented (C08, C14). This is not complete original P0 conformance or a proof. See SCALAR_PROFILE.md for normative scope.

## Release gate

Local alpha package prepared; independent confirmation of this patch, actual Windows/macOS/Node 24 runs (or narrowing the support claim), license selection and approval for publication remain open. CI matrix is configured, not executed. No production sandbox or formal verification is claimed. See RELEASE_0.1.0-alpha.3.md and raw logs in the source archive.

## Local maintenance check, 2026-12-13

Both scanners now terminate line comments at LF, CR, CRLF, U+2028 and U+2029.
Offsets refer to the original source. The scalar IR, replay rules, costs and API are unchanged.
The new deterministic tests in tests/comment-lines.test.mjs and
research/g2/tests/comment-lines.test.mjs require no seed. They failed before the scanner fix.
Linux, Node 24.24.0, TypeScript 5.8.3. With tsc on PATH, npm test passed 103/103.
The G2 build and research suite passed 507/507. Calibration replay verified.

```sh
npm test
tsc -p research/g2/tsconfig.json
node --test --test-concurrency=4 $(find research -name '*.test.mjs' | sort)
node bin/flow.mjs examples/calibration.flow --host examples/calibration.host.json --verify
```

The reports for older releases retain their original counts. No new cross-platform
or performance claims are made.
