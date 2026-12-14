# Scalar profile — CF-scalar-0.1 / tstm-poc-4

Status: experimental reference implementation, package 0.1.0-alpha.3. This is a scope declaration, not a complete formal specification or security certification.

## Contract and precedence

- LANGUAGE_SPEC defines the surface subset and parse/validation boundary. SEMANTICS and RUNTIME_SPEC define the execution subset. This profile defines scope and clarifies interpretation of those documents; the CLI contract is in RUNTIME_SPEC.
- COMPUTATIONAL_MODEL and VISION are broader design drafts. CONFORMANCE is evidence, not a normative specification. Concept 2.x and any proposed checkpoints/branching are not implemented obligations.
- The reference code determines currently underspecified exact cost and error-precedence details; this is known specification debt, not an independent formal oracle. Changes affecting observable IR execution or cost require an announced semantic version policy. Parser/CLI patches may change accepted text or presentation without changing existing IR replay rules.

## Included

Finite binary64 numbers with negative-zero normalization, Bool, String, Null; scalar signal/derive DAG, event handlers, timer bodies, bootstrap, exact integer-ms duration conversion, lexicographic scheduling (t, microstep, sequence), one queued item per transaction, RYW and final consistent committed derived values, fail-stop semantic faults, simulated effect requests/results, logical limits, records/actions, exact canonical replay with recorded configuration. IR conditional expressions exist; no textual conditional statements. A timestamp is not a transaction; committed outputs can expose successive reads inside a successful transaction. No claim of arbitrary driver partition equivalence.

## Boundary distinctions

1. Invalid program or initialization failure may throw without a returned instance. A bootstrap fault can return an instance with a replayable fault history. Lifecycle is ready/faulted; halted/close is excluded.
2. Rejected driver actions leave state and semantic history unchanged. A drive call may commit multiple items before fault; it is not one transaction. A no-op idle drive is omitted, while advancing idle time is charged and recorded.
3. `state()` is a projection, not a restorable or sufficient Markov state. Remaining history/action budgets matter. `trace()` contains program, effective limits/grants, accepted actions, records and final projection. Replay is consistency checking, not proof of origin or authentic external inputs. No first-divergence location is promised.
4. Faults preserve previous committed effects/output; staged changes are discarded, but consumed work, spent fuel and allocated IDs are not generally refunded. Compact terminal faults may omit an item or full state. Native host/OS failures are outside the semantic guarantee.
5. Parser success means syntactic lowering, not full validation; the constructor validates the IR. Existing read-shadowing/write-to-signal rule remains in this version.

## Exclusions and evidence

C08 named functions/transitive purity and C14 collections are excluded. C20 is partial: logical limits only, cost schedule not fully formalized. No locals, general loops, components, machines, checkpoint/restore, branching, real I/O, physical real-time/heap limits, untrusted-code isolation, crash durability or cross-platform replay guarantee. No scientific novelty or product advantage claimed. Local verified environment: Linux x64 Node 22.16.0, TypeScript 5.8.3; other CI targets unverified. See CONFORMANCE for scenario-level evidence. Package remains private and UNLICENSED until owner approval.
