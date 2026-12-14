# Companion Flow G2 — public-facing specification (RC3)
Normative candidate for the existing `tstm-batch-1-preview` profile. Historical G2 README and kernel remain authoritative in case of discrepancy. No general-purpose or verified-language claim.

## Text grammar (informal EBNF)
```
program    = { declaration | statement | ";" } ;
declaration= "signal" id "=" scalar | "derive" id "=" expr
           | "event" id "(" [ id { "," id } ] ")"
           | "on" id "(" [ id { "," id } ] ")" block ;
block      = "{" { statement | ";" } "}" ;
statement  = id "=" expr | "print" "(" expr ")"
           | "emit" id "(" [ expr { "," expr } ] ")"
           | ("after" | "every") decimal unit block
           | "request" id "(" expr ")" "then" id ;
unit       = "ms" | "seconds" | "minutes" ;
scalar     = [ "-" ] decimal | string | "true" | "false" | "null" ;
```
ASCII identifiers start with letter/underscore; subsequent letters, digits, underscores. Reserved tokens cannot be identifiers; kernel max length 128. JSON-style double-quoted strings, no literal newline, `//` comments, optional semicolon. Decimal digits with optional fractional part (no exponential notation). Expression precedence from lowest to highest: `||`, `&&`, `==`, `<`, `+ -`, `* /`, unary `-`; binary operators left associative; parentheses. Closed IR has a lazy `if/then/else` expression; RC3 exposes it in text as `if(condition, yes, no)` (see RC3 note). Q1 bounds expression AST height at 64 and block nesting at 32; source length 100,000 UTF-16 units; recursive expression parse limit 128. Kernel additional component depth/size limits may reject programs that parse. No implicit conversions: arithmetic and `<` numeric; `&&`/`||` Boolean and short circuit; equality strict scalar; divide by zero faults; numbers finite JS binary64, zero canonicalized. Initial signals are literals. Durations exact decimal milliseconds, safe nonnegative integer; `every` nonzero. Timer bodies cannot capture event parameters.

## Execution
Signals writable, derives read-only, acyclic static dependencies; event parameters local to handlers. Declarations share a namespace. Handler parameters must match declaration; matching handlers run transactionally in declaration order. `emit` schedules same logical time at next microstep; positive delay schedules microstep 0 at future time; zero-delay `after` schedules next microstep. `request` creates simulated pending capability request; only host plans can supply result for designated reply event, with `(id,ok,value)`. Missing grant/type errors may fault. State ordering `(t,μ,sequence)`, consistent derived reads during transaction, outputs commit together with staged writes. Fault rolls back staged data, not fuel/trigger/allocated IDs. Archive abort rolls back attempted kernel operation. Initialization and bootstrap precede staged inputs. `complete` means plan finished, not queue empty.

## Plan, replay, and observations
JSON stages: `{ "until": 4, "inputs": [...] }`; strictly increasing nonnegative safe integer horizons. Input `{"kind":"inject","name":"reserve","args":[2],"at":1}` or `{"kind":"respond","id":0,"ok":true,"value":3,"at":6}`. All inputs admitted in declared order before dispatch to the stage horizon. After first stage input time must exceed the previous horizon; input may be later than current horizon. Replies require existing pending requests. A work unit admits input, dispatches next eligible item, or closes stage. Session statuses: paused, complete, faulted, rejected, infrastructure-abort. Replay compares canonical trace under same plan, program, limits, capabilities; no physical durability or provenance guarantee. `forkAtBarrier` only extends complete closed plans. No live state transfer across code versions.

Default limits (see kernel for exact validation): fuel 100000, perTransaction 10000, queue 1000, microstep 1000, string 4096, journal 1000, outputs 1000, recordChars 500000, historyChars 8000000, programChars/stateChars 500000, pendingEffects 128, outputChars 100000. Some limits can be overridden under caps. Limits are logical; do not run untrusted data on a public server. Full historical specifications, format versions and requirements semantics remain in original source archive; this brief is not an exhaustive formal grammar or formal proof.

## RC2 implementation compatibility note
Same G2 profile and trace schema. No grammar, logical fuel, archive quota or public validation change intended. RC2 uses exact internal canonical lengths and shares immutable in-process objects; exported traces retain their established format. New `recordCount()` returns a scalar count and does not expose journal objects. Historical and imported traces must still replay. This is a bounded regression result, not formal equivalence proof.

## RC3 textual conditional and tooling
`if(condition, yes, no)` is an expression in the G2 text parser, equivalent to the already existing closed IR `{if: condition, then: yes, else: no}`. It is a contextual form (a bare `if` identifier remains legal; Legacy unchanged). It can occur in derived expressions, assignment, arguments, print and payload; not in a signal's literal initializer. Condition must be Boolean, only the selected branch executes, both branches participate in static reference validation, and normal AST depth/fuel/transaction/resource checks apply. It is a primary expression with parentheses and commas. Example `derive fee = if(balance < 10, 2, 0)`. Existing grammar and trace schema otherwise unchanged. `advanceToBarrier(maxUnits)` is a bounded session API stopping at the next stage boundary or terminal state, with identical individual work units and charge schedule. Optional parser source-location side tables are not in the program IR or trace. `docs/CHANGE_AUDIT.md` specifies the new local analysis profile. Historical embedded research demos are not the current public UI.
