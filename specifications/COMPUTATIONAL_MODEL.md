# Companion Flow — Computational Model

**Model:** Temporal State Transition Model (TSTM)  
**Revision:** 0.1-draft.1 | **Target:** experimental Runtime / Preview  
**Status:** proposed normative design, not an implemented or verified specification.

The keywords MUST, MUST NOT and MAY describe intended conformance requirements.
This document is the initial source of truth for Runtime semantics; later
specifications must refine it without silently changing these requirements.

## 1. Purpose and scope

Companion Flow is intended to become a general-purpose programming language with
first-class semantics for deterministic, reactive, transactional and temporal
computing. Its initial target is small, single-threaded dynamic systems:
educational simulations, observable event-driven programs and virtual agents.

The central hypothesis is that a language-controlled execution model can make
state transitions, time, dependencies, effects and replay easier to reason about
together. TSTM is a working design name, not a claim of a novel mathematical
formalism or superiority over existing languages.

The 21-day target is a small reference Runtime, a minimal text frontend and
executable conformance examples. Bytecode, VM, concurrency, distributed execution,
dynamic dependency tracking, full component instantiation and real hardware
integration are not required.

### 1.1 Priority boundaries

| P0: reference core | P1: after core conformance | Deferred |
|---|---|---|
| State, immutable values, transactions, static reactive graph | Named finite state machines | Reusable component instances and ports |
| Scheduler, events, virtual time | Debugger snapshots and state restore | Parallel and distributed execution |
| Journal, replay, resource limits | CLI and simple Playground | Bytecode, VM, JIT |
| Simulated effect boundary and explicit host inputs | Richer library and typed annotations | Live async I/O and hardware effects |
| Minimal interpreter and frontend | Additional demonstrations | Dynamic dependency graph |

A host-driven Runtime API is sufficient to exercise the core before the parser exists.

## 2. Abstract machine

For a fixed program P, semantic version V and deterministic configuration K:

    step(P, V, K, S) -> (S', O, J)

S is the internal state, O is an ordered list of newly committed observable
outputs, and J is a journal record. The transition chooses the next queued item
rather than accepting an arbitrary event selected by a host callback.

Host inputs are separate, explicit boundary actions:

    inject(S, input, timestamp) -> (S', J)
    advance(S, horizon) -> (S', J)

The latter operation changes time only under the rules in section 6. An invalid
boundary action leaves S unchanged and returns a diagnostic. There are no
unrecorded callbacks that can mutate S.

A program configuration may include an instruction budget, queue and value
limits, and granted capability names. These are fixed at initialization.

### 2.1 State

    S = (M, D, G, Q, T, N, A, F, B, L)

| Field | Meaning |
|---|---|
| M | Persistent global bindings, signal values and immutable program data |
| D | Committed cached derived values |
| G | Static dependency graph constructed from P |
| Q | Pending scheduled work items in deterministic order |
| T | Current logical clock (milliseconds and microstep) |
| N | Next unique sequence number for queue insertion |
| A | State-machine states (empty in P0) |
| F | Pending effect-request records and next effect identifier |
| B | Remaining deterministic run budget and counters |
| L | Lifecycle: ready, running, halted, or faulted |

P contains declarations, handler registration order, function definitions and
timer templates. It is immutable during execution. The evaluation context
(stack, local variables and staged writes) is transient and exists only during
a transaction. P0 exposes no program-level operation that changes the
instruction pointer or snapshots a live stack.

The journal is append-only external to S; its cursor is part of any debugger
snapshot. Committed outputs are observable but cannot be read back by Flow code
unless the host provides an explicit recorded input. Randomness is excluded from
P0 builtins; a future PRNG must add its algorithm and state to the model, or
random values must enter through recorded inputs.

### 2.2 Initialization

1. Validate names, declarations, effect references and static dependencies.
2. Register all declared events and handlers in source order. P0 has one global
   program namespace; registration is not dynamic.
3. Initialize global constants and signals in declaration order using pure
   expressions that refer only to earlier initialized global values. Derived
   declarations are evaluated after these initializers in topological order.
4. Start at T = (0, 0), sequence counter N = 0, empty Q, no pending effects,
   and configured budgets. Initialize D consistently with M.
5. Execute an optional bootstrap block as one transaction at (0, 0).
   Initial timers can be registered in this block. Commit it before accepting
   external inputs or executing scheduled work.

Initialization failure produces a diagnostic and a faulted instance; no
partially initialized instance is exposed as ready and no effects are published.
The initial journal includes version, program identity, initial inputs if any,
configuration and bootstrap outcome.

## 3. Values, memory and evaluation

P0 values: finite binary64 Number, Bool, String, Null, immutable List and
immutable Record. Named functions are callable definitions, not serializable
values in P0. Duration and Instant are distinct checked integer-millisecond
quantities in the Runtime API; surface syntax is defined later.

- No implicit type coercion or truthiness. Conditions must be Bool.
- Number arithmetic supports +, -, *, / and remainder; division/remainder by
  zero and non-finite results are faults. Negative zero is normalized to zero.
  Literals must denote finite values. Transcendental functions are excluded.
- Evaluation order is left to right, with short-circuit boolean operators.
- Equality is structural for lists and records, type-sensitive, and exact for
  normalized finite numbers. Strings are compared by UTF-16 code units;
  locale-dependent ordering is not part of P0.
- Lists preserve insertion order and have zero-based indexing; out-of-range
  reads are faults. Record keys are strings; keys are unique. Canonical record
  traversal and serialization use lexicographic UTF-16 code-unit order.
- Assignment replaces a binding; collections cannot be mutated in place.
  Updates create new values. An implementation MAY use structural sharing.
- Constants and derived bindings cannot be assigned. Mutable global bindings
  may be read by handlers; only signals may serve as mutable reactive inputs.
- Functions use lexical scope, local variables and parameters. Named functions
  may call named functions, including recursion subject to the call-depth budget.
  Closures, host objects and arbitrary JavaScript values are not P0 values.
- All host data is validated and copied into the Flow value model before use.

There is no reference identity for collections. For a = [1, 2], b = a, and
a = append(a, 3), b remains [1, 2]. The host garbage collector may manage actual
storage, but language semantics MUST NOT depend on its timing.

## 4. Atomic transactions

### 4.1 Boundary

One dequeued event (including all matching handlers in declaration order) or
one dequeued timer callback constitutes one transaction. Bootstrap is also a
transaction. There are no nested transactions. Calls made within a transaction
execute in its context.

All handlers for a single event share the same working state, so a later
handler sees changes made by an earlier one. A failure in any handler rolls back
the internal changes made by all handlers for that event.

### 4.2 Lifecycle

    Dequeue item; set logical time
    Begin transaction on committed state
    Execute handlers / callback
    Resolve dirty derived values
    Validate state and deterministic resource limits
    Commit staged changes
    Publish ordered outputs and effect requests
    Append commit record (logically atomic with publication)

The last three operations form a single logical commit in this in-memory
prototype. No observer or host callback may interleave with them. This is not
a guarantee of crash-durable atomicity.

A transaction stages changes to globals, derived caches, automata, new queue
items, pending effects and console outputs. A repeat timer's next occurrence is
also staged as part of its successful firing transaction.

Read Your Writes is mandatory. A read sees prior writes in the transaction.
Reading a dirty derived value first refreshes its dependencies. This may
recompute it more than once if later writes invalidate it again.

At commit, every derived binding is consistent with the committed signals.
External observers may see the committed state only, or the ordered committed
output batch. Explicit print calls may intentionally expose historical
transaction-local readings in that batch; they are not intermediate
state-observer notifications.

### 4.3 Failure

A fault (type error, division by zero, cycle validation failure, denied effect,
resource exhaustion, etc.) has these consequences:

- Roll back all staged data changes, pending outputs, new events, timer
  registrations/rescheduling and effect requests.
- Keep the triggering item consumed and logical time at its timestamp.
- Do not refund deterministic work already spent. Do not reuse sequence IDs
  allocated in a failed transaction (gaps are permitted).
- Preserve previously committed queue items, data and pending effect records.
- Append a fault record, set lifecycle to faulted, and stop dispatching.
  No automatic retry and no further injection into a faulted instance.

A fault record is observable diagnostic information, not a committed console
output from the failed handler. Faulted state is inspectable but not resumable
in P0.

If the next repeat occurrence cannot be scheduled (e.g. overflow or queue limit),
the firing transaction faults before commit.

## 5. Reactive semantics

A signal is an explicitly declared mutable reactive input. A derived binding
is read-only and has a pure defining expression. Each expression has a static
set of dependencies determined at validation.

### 5.1 Dependency graph

G is a directed acyclic graph: edges point from inputs to consumers. Source
dependencies are signals, constants and other derived bindings. References
to mutable ordinary globals are forbidden in derived expressions.

- Reject all cycles before running the program, even cycles appearing in
  currently inactive conditional branches.
- A conditional includes the union of dependencies in its condition and both
  branches. Dynamic dependency tracking is deferred.
- A write to a signal marks all transitively dependent nodes dirty. A read of
  a dirty node evaluates the necessary dirty ancestors before that node.
- At commit, resolve all remaining dirty nodes in topological order; ties
  between eligible nodes are broken by declaration order.
- Each node is clean until an upstream signal is written again. P0 may mark
  nodes dirty even when the assigned value equals the previous value.

There are no automatic watch handlers in P0. A future watcher must run only
after a consistent commit and through the common scheduler.

### 5.2 Purity

Derivations may use only pure builtins and statically validated pure named
functions. Such functions may compute on their arguments, constants and local
immutable or local mutable scratch values, but cannot access mutable globals,
signals or derived bindings directly. Reactive inputs must be passed as
arguments, making dependencies visible at the call site.

The validator checks all transitively reachable callees; the evaluator also
enforces a pure execution mode. In that mode, writes to persistent state,
print, emit, timer operations, external effects and clock access are forbidden.
Loops and recursion remain subject to deterministic resource budgets.
An effect indirectly hidden inside another function is still forbidden.

Example (illustrative syntax, not a finalized grammar):

    signal a = 1
    derive b = a * 2
    derive c = a * 3
    derive d = b + c

    on update() {
        a = 10
        print(d)   // staged 50
        a = 2
        print(d)   // staged 10
    }

After success the observer sees a=2, b=4, c=6, d=10 and the output batch [50, 10].
On failure the observer sees neither print output nor staged data changes.

## 6. Events, scheduling and virtual time

### 6.1 Total order

A scheduled item contains a kind (event or timer), immutable payload, and key:

    key = (t, mu, seq)

t is a non-negative integer millisecond; mu is a non-negative microstep;
seq is a unique increasing insertion sequence number. Keys compare
lexicographically. All three are checked safe integers in the reference Runtime.
Overflow is a deterministic fault (or a rejected host action at a boundary).

- An emitted event is scheduled at (current t, current mu + 1).
- A one-shot timer with delay 0 follows the same rule.
- A positive-delay timer is scheduled at (current t + delay, 0).
- Repeating timers require a strictly positive period. Next due time is
  previous due time + period, not wall-clock completion time.
- Items with identical (t, mu) execute in sequence-number order.
- All handlers of an event finish before the next item is dispatched.
- An event without handlers is a successful no-op transaction.
- Events must be declared; argument arity must match. Payloads are immutable.
  Handler parameters bind to the supplied values. No event coalescing.

Sequence numbers are assigned when staging or accepting a queue insertion.
Microstep limits and run budgets prevent unbounded zero-time chains.

### 6.2 Host input admission

External inputs are admitted only between transactions through explicit host
actions. For requested timestamp t:

- t < current t: reject (past input).
- t = current t: insert at (t, current mu + 1).
- t > current t: insert at (t, 0).

Assign seq in admission order; an input cannot preempt a running transaction.
Each admission, including rejected attempts if included in the replay scenario,
is logged with the requested timestamp and payload. No wall clock or platform
event-loop order is implicitly consulted.

### 6.3 Driving execution

`step()` processes exactly one pending item, advancing T to that item's tag.
If the queue is empty it returns idle without changing T or faulting.

`runUntil(h)` requires h >= current t. It processes all pending items with
t <= h, including items created during the run, until they are exhausted or
a fault occurs. On success, if current t < h, T becomes (h, 0);
if already at h, the current microstep is retained. Items after h remain queued.
`runUntil` is a host driver, not an instruction that handlers may call.

There is no unbounded default run mode required for P0. Empty queue means idle,
not permanent termination: a host may submit additional inputs. A host may
explicitly close an idle instance with no pending effects; this sets halted.
Halted and faulted instances accept no further work.

Example: two timers due at t=5,000 have keys (5000,0,10), (5000,0,11).
If the first emits an event, its key is (5000,1,12). Execution order is
first timer, second timer, emitted event.

## 7. State machines and composition

P0 can express a finite state machine with a signal containing an enumerated
string and event handlers. A dedicated `machine` construct is P1.

Proposed P1 contract: one named singleton machine, explicit initial state,
one transition per (state, event) pair, no hierarchy, no implicit parallel
regions. Duplicate transition definitions are invalid. Transition handlers
must use the same transaction as the triggering event; a transition is a staged
state update, not a separately scheduled action. Exact syntax, transition
ordering relative to other event handlers and entry/exit semantics must be
defined before implementation. P0 does not claim these features.

Reusable instances, private state, typed input/output ports and component
composition are deliberately deferred. They will need explicit ownership,
namespace and inter-component scheduling rules. TSTM does not yet establish a
composition theorem or prove equivalence for arbitrary components.

## 8. Controlled effects and capabilities

P0 supports only a simulated request/response boundary. Flow code cannot use
native host APIs directly. An explicit host configuration grants a fixed set
of named capabilities with argument validation and allowed value sizes.
Unlisted capability requests fault the transaction. A program declaration
of requirements is not itself a grant.

`request(capability, payload)` stages a request, identified by a deterministic
request ID. P0 does not return a synchronous external result. Requests are
published only after successful commit and entered into pending state. No
external I/O is performed by the reference simulation adapter. Console `print`
is a separate buffered internal output primitive.

The host supplies any response as a logged boundary input. An accepted response
must reference a published, still-pending request. Admission queues an internal
result event with request ID and success/error data, and marks that request
as responded (duplicate responses are rejected). The result event consumes
the pending record on dequeue; if its handler faults, the result is still
consumed and its error is recorded. The host adapter must not re-enter a
running transaction.

During replay, results come from the recorded input log; no live capability
is invoked. Internal commit success is independent of external operation success.
There is no promise of exactly-once I/O, atomic physical actions, crash recovery
or undoing an already executed external effect. Real I/O is out of P0 scope.

## 9. Journal, trace and replay

### 9.1 Trace structure

The trace header identifies P, V, K, and normalized initial values. It contains
the bootstrap outcome. Record boundary actions and transaction outcomes in
logical order. Each transaction record includes:

- triggering item's kind, identity, key and payload;
- committed or fault status, stable error code if applicable;
- committed state (or canonical digest plus reconstructable data);
- ordered output and effect-request batch;
- budget counters and relevant scheduler state.

For the reference prototype, canonical full state records are acceptable.
Host timestamps, elapsed milliseconds of real execution, JavaScript stack
traces and object addresses are excluded from normalized traces.

Canonical data encoding MUST preserve types and collection semantics, use
deterministic key ordering, distinguish queue item kinds, and include every
future-relevant field of S. P0 can compare canonical structured records
directly rather than relying on a hash. Derived values are included or
deterministically reconstructed; the selected encoding is fixed for a version.

### 9.2 Replay

Replay creates a fresh instance of the same P, V and K. It reproduces logged
host admissions and driver actions in their original order, comparing each
resulting transition and output against the reference trace. It never invokes
a real external effect. Divergence is reported at the first mismatching record.
A replay log with mismatched identity, version or configuration is rejected.

The target property is:

    normalize(trace(run_1(P, V, K, S0, I)))
      = normalize(trace(run_2(P, V, K, S0, I)))

Here run_1 and run_2 are independent executions and I is the complete ordered
boundary-action sequence, not only a list of event names. This is a conditional
guarantee with the same budgets and Runtime semantics. It is not a proven
cross-platform or cross-version guarantee.

### 9.3 Historical inspection (P1)

Full Runtime snapshots at quiescent transaction boundaries include M, D, G,
Q, T, N, A, F, B, L, and journal position; P, V and K are referenced by identity.
Any future PRNG state must also be included. No stack snapshot is required
at these boundaries.

Restoring such a snapshot in a debugger creates a separate replay/inspection
instance or branch; the original log remains immutable and live effects stay
disabled. Program-level data checkpoint/restore, if added later, is different:
it cannot rewind time, queue, IDs, journal or control flow and must perform a
new validated reactive transaction. Exact eligible fields and scope are P1
design work. Instruction-level step-back is not in P0.

## 10. Resource governance and errors

### 10.1 Required limits

The reference Runtime must enforce configured deterministic limits for:

| Limit | Purpose |
|---|---|
| Total execution fuel and per-transaction fuel | Bound computation |
| Call depth | Bound recursion |
| Pending queue items and microstep | Bound event amplification |
| Value size, collection length, string length and nesting | Bound data growth |
| Pending effect requests | Bound effect accumulation |
| Number of journal records and encoded record size | Bound history growth |

Fuel is charged for evaluation steps, statements, calls, scheduler operations,
dependency traversal and collection operations. Operations whose work scales
with data size charge per processed element or code unit. The exact cost
schedule is versioned in the Runtime specification before acceptance tests;
no unmetered arbitrary native callbacks are allowed. The total budget is not
restored by a failed transaction. A prototype may implement coarse size
accounting; it must not claim a precise process-memory cap.

Journal space for a final fault record is reserved. Commit checks record and
output size before exposing state. Once normal journal capacity is exhausted
the runtime stops with a bounded diagnostic. Output count and encoded output
size per transaction are also bounded.

The host may enforce an independent wall-clock timeout, process memory limit
or worker termination. Such environmental interruptions are not semantic Flow
faults and are not promised to be replayable. Browser isolation of untrusted
programs, production security review and robust host containment are separate
requirements; P0 is not a production-grade sandbox.

### 10.2 Stable diagnostics

| Code | Condition |
|---|---|
| E_DECL | Invalid or duplicate declaration / reference |
| E_CYCLE | Static dependency cycle |
| E_PURITY | Forbidden operation in pure execution |
| E_TYPE | Invalid operand or value type |
| E_ARITY | Incorrect argument count |
| E_DIV_ZERO | Division or remainder by zero |
| E_NUMERIC | Non-finite numeric result |
| E_INDEX | Invalid collection index |
| E_TIME | Invalid time, delay or checked integer overflow |
| E_CAPABILITY | Capability not granted or payload invalid |
| E_LIMIT | Deterministic resource limit exceeded |
| E_INPUT | Invalid boundary input / response |
| E_REPLAY | Trace identity or replay mismatch |

Validation errors prevent initialization. Execution errors fault the current
transaction. Host admission errors reject the boundary action without changing
the running state. Implementations may attach source spans and details, but
these are not allowed to alter state-transition behavior.

## 11. Core invariants and proof obligations

For every initialized ready state and successful commit:

1. **Consistency:** all committed derived bindings equal their defining pure
   expressions evaluated against committed dependencies.
2. **Atomicity:** staged state changes, queued work and outputs are visible
   together; on failure none of those changes is exposed.
3. **Ordering:** queued keys are unique; dispatch selects the least key.
4. **Time:** logical tags never decrease along forward execution.
5. **Effect isolation:** only granted validated requests from successful
   transactions enter the published output sequence.
6. **Determinism:** transition selection, evaluation, graph traversal, output
   order and resource charging have no unspecified choices.
7. **History:** every committed transition or terminal fault has a normalized
   record; replay reproduces the same trace under the stated assumptions.

Fault transitions preserve committed data consistency, while time, consumed
work, sequence counters and budgets can change as specified in section 4.3.

A determinism proof outline is by induction over explicit boundary actions and
scheduler transitions: fixed initialization; a unique smallest key; fixed
handler/evaluation/dependency ordering; deterministic staged validation and
commit or fault. This is a proof obligation, not a formal proof. It depends
on the interpreter and cost model satisfying the above rules.

Observational equivalence for this draft means equality of normalized
committed traces (including outputs, effects, stable faults and logical time)
for a fixed scenario and configuration. It does not imply general contextual
equivalence of arbitrary programs or equivalent resource consumption across
different implementations.

## 12. Conformance scenarios

The initial Runtime API tests should run without a parser. The same cases
should then be expressed using Flow source once the frontend is available.

| ID | Scenario | Required observation |
|---|---|---|
| C01 | Diamond: a=1, b=2a, c=3a, d=b+c; set a=10 | Committed d=50; no intermediate observer update |
| C02 | Set x=20, read y=2x; set x=30, read y | Successful output batch [40,60] |
| C03 | Two handlers increment and then print | Registration order; second sees incremented value |
| C04 | First handler writes, emits, prints; second divides by zero | All staged writes, emissions and output discarded; trigger consumed |
| C05 | Handler emits another event | New event runs after current event commits |
| C06 | Two same-time timers; first emits nested event | Both timers before nested event; correct microsteps |
| C07 | Cyclic derive declarations | Initialization rejected with E_CYCLE |
| C08 | Derive calls function which prints indirectly | Rejected or faulted with E_PURITY; no output |
| C09 | Self-emitting event chain | Deterministic E_LIMIT, no unbounded execution |
| C10 | Staged external request followed by failure | No published request |
| C11 | Ungranted capability | E_CAPABILITY, no request |
| C12 | Two independent runs with same action log | Identical normalized traces |
| C13 | Replay with changed program or altered recorded transition | E_REPLAY, no live effects |
| C14 | Copy a list and append through new value | Original copied value unchanged |
| C15 | runUntil before and at a timer's due time | No early dispatch; due work executes at its tag |
| C16 | Timer interval zero / negative delay | E_TIME |
| C17 | Host response delivered twice | First accepted; second rejected without state change |
| C18 | Repeat timer with period p | Due times n*p relative to original registration |
| C19 | Conditional derive with two source branches | Static union of dependencies; correct value after writes |
| C20 | Journal or output capacity reached | No partial commit; bounded terminal diagnostic |
| C21 | Same-timestamp host input after a completed step | Scheduled at current microstep + 1 |
| C22 | Host past input | Rejection; no state mutation |
| C23 | No pending events, runUntil future horizon | Clock advances to horizon; no fabricated event |
| C24 | Request success; later result handler faults | Request already committed; result consumed; handler changes rolled back |

Add seeded property-based tests for random acyclic graphs (compare with a
full recomputation reference), random event schedules (compare with sorted
keys), rollback of generated failing actions, and replay of generated bounded
scenarios. Test seeds and failing inputs must be recorded. Test results are
empirical evidence, not formal verification.

## 13. Implementation gates (21-day target, not a delivery promise)

1. Days 1–3: review this draft; fix abstract IR, value rules and fuel/trace encoding.
2. Days 4–7: implement a small TypeScript reference Runtime without a parser;
   state, queue, transaction and budget tests.
3. Days 8–11: static reactivity, event dispatch, logical clock; C01–C09,
   C14–C16, C18–C19, C21–C23.
4. Days 12–13: simulated effects, journal, replay and remaining core tests.
5. Days 14–17: minimal lexer, parser, AST interpreter and matching source-level
   examples. Avoid arbitrary JavaScript eval or transpilation to unrestricted JS.
6. Days 18–21: one CLI or browser demo, regression tests, documentation and
   release review. If core conformance is incomplete, publish only an explicitly
   limited prototype; cut optional syntax and UI before weakening guarantees.

Exit criterion for P0: repeatable execution of the required conformance
scenarios, published specification limitations, and a working example
combining a signal, derived value, scheduled event, committed output and replay.
A Runtime-only prototype is not yet a standalone language release.

## 14. Open work and decisions for review

This document chooses, rather than assumes user approval of, the following
trade-offs: one event per transaction; Read Your Writes; static conservative
dependencies; superdense logical time; fail-stop errors; immutable data;
buffered output; simulated asynchronous effect responses; no source-level
rewind; single program instance; same-version determinism.

Remaining design work before a complete language implementation:
exact grammar, name binding and interpreter IR; versioned fuel cost schedule;
canonical trace schema; P1 machine ordering and data-restore semantics;
component interfaces; live effect delivery and cancellation; cross-platform
numeric conformance; independent containment/security evaluation.

No implementation, test pass, performance measurement, formal proof, literature
novelty claim or production-readiness claim is established by this draft.
