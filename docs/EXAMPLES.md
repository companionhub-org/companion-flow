# Executable examples

Run from the extracted project directory with Node.js 22+. All examples use trusted local data and logical time. `--verify` also validates replay.

| Example | Command (append to `node bin/flow.mjs`) | Expected result |
|---|---|---|
| Sensor | `examples/sensor.flow --until 5000 --verify` | 24, 31 |
| Calibration | `examples/calibration.flow --host examples/calibration.host.json --verify` | calibration requested, true, 3, 23 |
| Solution mixing | `examples/solution.flow --until 20 --verify` | same-time timer, 6, sample committed; E_DIV_ZERO (intentional), exit 1 |
| Educational reservoir | `examples/reservoir.flow --until 8 --verify` | 8, false, 6, true, refilled, 110, 9, false, checkpoint, 7, true |
| Virtual Companion | `examples/virtual-companion.flow --until 5 --verify` | 1, true, 2, false, false |

The reservoir example joins fixed-rate timers, a derived graph, same-time ordering and event dispatch. Its separately implemented JavaScript fixture in `examples/reservoir-reference.mjs` independently computes the expected output, logical tags and final state. The calibration fixture has a separate JS oracle too. These comparisons test the selected semantics, not the superiority of Flow over JS or existing reactive languages. The virtual Companion is an abstract position/battery example, not a robotics controller; the reservoir is an idealized arithmetic exercise, not a validated scientific model.

RC3 adds inventory, service queue, energy and learning examples under `research/change-audit/applications/`. These are authored synthetic models with conditional expressions, staged inputs and timed/derived state. Try the `audit.json` from any directory; its baseline, intended change, defective candidate and alternative are reproduced by `benchmark.mjs` with paired JS modules. Not real users or production systems.
