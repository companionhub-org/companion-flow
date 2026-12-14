# Companion Flow 0.1.0-alpha.2 — Correctness release candidate

Local distribution only. The external alpha.1 audit found CF-BUG-001 (Replay envelope depth mismatch), CF-BUG-002 (inexact decimal duration conversion) and CF-BUG-003 (signal initializer grammar). This release addresses all three, without adding language features. Public release remains blocked pending external re-review, platform checks and the owner's license and publication decisions.

## Reproduction and changes

The original 82 tests passed before edits. Four new regression groups failed on alpha.1; the exact audit example (29 nested timers, 64 additions) printed 65 but direct Replay raised E_REPLAY. In alpha.2 it prints 65 and both direct replay and canonical JSON round-trip succeed.

| Issue | Change | Regression evidence |
|---|---|---|
| CF-BUG-001 | Separate component depth 128 and trace-envelope depth 130, retain component limits, derive default node budget from character budget | Exact reproducer, depth 130 accepted, depth 131 rejected; depth-128 program whose bootstrap faults still replays; persisted trace at maximum configured 16M history capacity; tamper rejection |
| CF-BUG-002 | Exact decimal rational conversion with bounded BigInt arithmetic; unit factors 1, 1000, 60000; reject fractional or unsafe milliseconds | 1.001 and 1.005 seconds accepted; fractional or overflow cases rejected; 400 generated valid conversions; minute fractions and safe-integer boundaries |
| CF-BUG-003 | Dedicated syntactic scalar-literal reader; separate expression path | Reject subtraction and parentheses in initializers, preserve negative literals, booleans, null and strings; normalize negative zero |

Parser was reformatted into readable functions and diagnostics now point to the offending token for durations, invalid identifiers and invalid string literals. No function, collection, loop, component or live external I/O was added. Numeric expressions are still binary64; only duration literal conversion uses BigInt internally.

## Serialization contract

The wrapper adds at most two levels above any record/action, and one above the program/state. The two-level headroom is derived from the schema, not an increase in component admission depth. Both record and action payload totals are capped at 16M encoded characters each; program and committed state at 1M each; fault state changes bounded metadata; one compact diagnostic, limits, capabilities and separators leave the conservative trace bound below 35M. The default encoder admits 64M characters. Each visited node emits at least one character, so the default node budget is tied to the character cap, rather than a separate 8M budget that could fail earlier. Explicit user node caps still apply. Component admission, record budget, cost schedule and trace schema `tstm-poc-4` remain unchanged. See RUNTIME_SPEC.md for the scope of the structural argument. No physical memory guarantee is implied.

## Validation

Linux x64, Node.js 22.16.0, TypeScript 5.8.3. 94/94 automated tests pass (82 existing, 12 added); coverage run also passes. Runtime compiled-JS coverage 99.57% lines / 94.39% branches; Parser 100% lines / 95.90% branches. Regression suite includes a trace above 15.9M characters, exact depth boundaries, bounded fault paths, rejected tampering, and exact durations. Tests and coverage are evidence for the scenarios exercised, not formal verification. See raw logs in the source bundle.

## Remaining blockers and technical debt

- Independent audit was of alpha.1, not this patch; independent re-review is pending.
- GitHub Actions already configures Linux, Windows and macOS with Node 22 and 24; no remote runs were executed here.
- Full-state copying/journaling, sorting and serialization remain costly. No performance improvement is claimed. Larger simulations may quickly exhaust logical budgets.
- Trusted-host experiments only; no sandbox, physical CPU/heap limits, trace authentication, real device access or proof of all semantic invariants.
- No scientific novelty or competitive superiority established. Package stays private and UNLICENSED; no GitHub/npm publication.
