# Execution semantics — scalar slice 0.1.0-alpha.3

The normative scalar profile is defined by SCALAR_PROFILE.md and the versioned slice documents. COMPUTATIONAL_MODEL.md is a broader design draft, not an implemented contract.

## Transition boundary

An initialization phase computes derives, then a bootstrap transaction registers timers or emits events. One queued event (all its handlers in array/declaration order) or timer callback is one transaction. Start by consuming the item and advancing to its tag. Use a working copy of memory, derived cache, pending requests and remaining queue; stage all writes, emissions, simulated effect requests and print outputs. Dirty descendants refresh on read and all dirty nodes are resolved before commit. Commit state and journal together without external callbacks. Fail-stop on a semantic error; discard staged changes, preserve previous committed data, consumed item, current tag, fuel spent and allocated sequence IDs. A fault exposes a diagnostic, not staged print output.

## Evaluation in the scalar slice

Values are finite binary64 numbers (normalize negative zero), strings, booleans and null. Conditions require Bool. `+ - * / <` require Number; `==` is type-sensitive scalar equality; `&& ||` short-circuit and require Bool on evaluated operands. Evaluation is left to right. Divide by zero faults. Conditional expressions evaluate exactly one branch, but their static dependency set is the union of all references. Signals are writable; derives are read-only. Derive expressions contain no statements or function calls. Event parameters shadow global names on reads; assignments target named signals. Timer bodies do not capture event arguments. They execute with no local parameters. No lexical functions or local declarations in this slice.

## Time and history

Keys are `(t, microstep, sequence)` ordered lexicographically. Future work goes to microstep 0; emitted/zero-delay work goes to the next microstep at the current time. Repeat periods must be positive, and next due time is computed from the previous due tag. `runUntil` includes its horizon and advances idle time only on success. Host injections are admitted between transactions, in the same future/current time manner. Past input is rejected unchanged. Host timestamps, horizons and response IDs normalize negative zero to zero. Trace comparison uses a fixed program, limits, version and successful non-idle driver/admission actions. Rejected and no-op idle actions are intentionally omitted from the semantic trace. An idle clock advance to a greater horizon is a committed, charged record. Driver partitioning can change budgets and observable outcomes. Simulated request/response is supported; no live external I/O, asynchronous native callback, wall clock or random primitive exists.

## Next normative work

Define named functions with purity validation and explicit lexical scope, immutable lists/records, broader resource accounting and independent conformance validation before accepting a full P0 implementation. The baseline calls for a halted lifecycle and broader resource coverage; these are not yet fulfilled. A scalar surface language is implemented. See RUNTIME_SPEC.md for simulated effect admission, consumption, rollback and replay rules.
