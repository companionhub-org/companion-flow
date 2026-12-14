# Companion Flow — Vision

Status: proposed, 0.1-draft.1. The computational model is authoritative.

Companion Flow is intended as a general-purpose language specializing in deterministic, reactive, transactional and temporal computing. It lets developers describe a dynamic system, execute it under controlled logical time, inspect committed state transitions and reproduce them from recorded inputs.

## Primary users and use cases

- Companion Lab: small reproducible discrete-event experiments.
- Companion Learn: interactive models with inspectable dependencies and state.
- Virtual Companion One: simulated state/event behavior, not direct hardware control.
- External developers: eventually an embeddable language, independent of Companion products.

## Testable hypothesis

A language-controlled runtime can make the combination of time, state, dependencies, event ordering, effect isolation and replay easier to reason about than ad hoc application logic. Evaluate this with equivalent programs, trace comparison and documented limitations. Do not claim novelty, superiority or production suitability without evidence.

## Priorities

Correctness before syntax breadth; deterministic behavior before optimization; bounded execution before public untrusted-code use; explicit effects before real I/O. Prefer a small coherent reference implementation. Bytecode, JIT, dynamic dependencies, components, robotics integration and advanced types are later research and engineering tasks.
