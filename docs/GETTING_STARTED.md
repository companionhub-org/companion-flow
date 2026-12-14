# Getting started — Companion Flow 0.1.0-alpha.3

Use Node.js 22+. Unzip the source bundle, enter `companion-flow`, and run `node bin/flow.mjs --version`. The prebuilt JS is included. For development, `npm install` and `npm test` rebuild and exercise the suite; TypeScript is pinned to 5.8.3. The tarball is for local installation only, before publication approval.

## 1. Write a program

Save the following as `first.flow`:

```flow
signal count = 0
derive doubled = count * 2
event tick()
on tick() {
    count = count + 1
    print(doubled)
}
every 2 ms { emit tick() }
```

```sh
node bin/flow.mjs first.flow --until 6 --verify
```

The output is `2`, `4`, `6` on separate lines. `Replay verified` goes to stderr. No physical waiting occurs. A periodic timer reschedules itself at its previous due time plus its period. The emitted event runs at the next logical microstep at the same timestamp.

## 2. Read the execution

`signal` declares a writable scalar; `derive` is a read-only expression with static dependencies; `event` declares a name and its parameters; `on` registers a handler. All handlers of one event form one transaction. A handler reads its own writes, including refreshed derives. `print`, emissions, timers and effect requests are staged. A fault rolls them back along with signal changes and stops execution. Consumed work, logical time and spent fuel are not restored.

`flow FILE.flow [--until MILLISECONDS] [--host SCRIPT.json] [--trace] [--verify]` runs the program. `--until` is inclusive; default without a host script is 0. `--trace` appends a canonical JSON trace to ordinary stdout, so stdout as a whole is not necessarily JSON. `--verify` reruns logged actions and compares the normalized trace, including the final state. A fault still returns nonzero, even when replay matches. `--help` and `--version` work without a file. No live I/O is available.

## 3. Simulated external interaction

Run `node bin/flow.mjs examples/calibration.flow --host examples/calibration.host.json --verify`. The JSON host script grants `calibrate` for numeric payloads, runs to t=5, submits the response for request ID 2 at t=8 and runs to t=10. That ID belongs to this fixture; a general host should obtain it from `pendingEffects()` rather than hard-code it. Requests become visible only after commit. Without a grant the request faults. A false result is data delivered to the result event, not an automatic rollback of the earlier committed transaction.

## 4. Embed in a Node application

Install the local `.tgz` in a consumer project, create an ES module `example.mjs`:

```js
import { parse, Runtime, replay, canonical } from 'companion-flow';
const program = parse('signal x = 1 derive y = x * 2 after 5 ms { x = 4 print(y) }');
const runtime = new Runtime(program);
runtime.runUntil(5);
console.log(runtime.state().derived.y); // 8
const saved = JSON.parse(canonical(runtime.trace()));
console.log(replay(program, saved).state().derived.y); // 8
```

This is the trusted host API. The runtime provides copied state/trace snapshots and accepts validated scalar inputs. It does not authenticate traces; a consistent rewritten trace may replay successfully. Do not run untrusted programs in a privileged process.

See the language reference and runtime contract for exact syntax, limits and error behavior. Functions, lists, user-defined local variables, arbitrary loops, components and real device integration are outside this alpha.
