# Companion Flow 0.1.0-alpha.3 — targeted audit fixes

> Historical development record. Its release gates and licensing status describe the earlier snapshot. For the current source bundle, see the root README, LICENSE and SECURITY documentation. Historical evidence is retained unchanged below.


Local candidate, not published. Based on alpha.2 and the supplied independent review. No change to runtime.ts, public IR, transaction semantics or tstm-poc-4 trace format.

- CF-BUG-004: duration fractional suffix scanned once backwards instead of unanchored regex; exact rational conversion and limits unchanged.
- CF-BUG-005: CLI stops on rejected driver action, publishes committed outputs/optional trace and verifies the prefix when requested, reports error and exits 1. Does not fabricate a semantic record for the rejected action.
- Added 7 runner tests (long durations, three rejected-driver cases, terminal fault, RV-01 and RV-03 counterexamples). All 94 prior cases retained, version assertion updated. Three rejection regressions failed on alpha.2 as expected; 101/101 pass after patch.
- Added SCALAR_PROFILE and clarified state projection, parse boundary, normative precedence, lifecycle and rejected actions. Formal cost/error schedule, checkpoint and branch rules remain design work.

## Evidence

`npm test` on Linux x64 / Node 22.16.0 / TypeScript 5.8.3: 101 pass, 0 fail. `audit/alpha3/` includes original supplied independent script/log and adapted script; only CLI expected behavior changed, no oracle changes. Local rerun passed all script assertions including 60 scenarios × 3 executions, 216 budget combinations and 1200 duration cases. This is a developer rerun of an independently supplied script, not a new independent audit. Timing samples in its log are not hard guarantees.

## Open gates

Independent targeted confirmation of patch; Windows/macOS and Node 24 CI or explicitly narrow supported environments; owner license and publication approval. No production sandbox or complete formal proof. Runtime scalability, product value and scientific novelty remain unproven. No new language constructs or optimization of runtime in this patch.
