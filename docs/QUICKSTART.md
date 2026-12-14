# Quick Start
1. Open `index.html` and select Account deposits. Click Run. Inspect the record slider and printed values. The final balance is 16 for the preloaded inputs 2 and 4.
2. Change `balance + n` to `balance + n + 1`; final balance becomes 18. Pin the original source before editing; Compare with baseline now reports bounded behavior differences. Replay verifies the new trace against its own program, not the previous behavior.
3. Resource lease: change 5 ms to 7 ms and inspect the timed output. Invalid denominator: change the first input argument to 0; the handler faults and staged writes are rolled back.
4. Export project to resume editing; export trace to preserve evidence. Import a trace to replay. A trace with altered state is rejected. No source is sent anywhere by the app.
5. Write a fresh program:
```flow
signal total = 0
event add(n)
on add(n) { total = total + n print(total) }
```
Plan:
```json
[{"until":4,"inputs":[{"kind":"inject","name":"add","args":[3],"at":1}]}]
```
Expected output 3. Logical time is not wall-clock time. `complete` means the plan ended, not that all future timers were exhausted.

## Exercises
- Stock: alter replenishment and check final inventory; add a scenario with no input.
- Alarm: vary threshold and see when the derived Boolean changes.
- Retry: add a third retry timer; compare output/state at two horizons.
- Event cascade: add a second event; avoid infinite recursion (resource limits).
- Periodic sensor: change sample period and compare timestamps.
- Rollback: test zero and nonzero denominators, explain why a fault is not a successful run.
- Export a trace, modify a copy, and explain why replay rejects it.

The first 12 examples come from `research/release-rc/tasks.mjs`; the four extended conditional models come from `research/change-audit/models.mjs`. They are synthetic teaching models, not production implementations. Browser does not allow host capabilities; CLI can simulate them using trusted config.

Try an extended example and change a conditional or timer. Pin baseline before editing. For multi-scenario audit and optional single-site repair, see [Change Audit](CHANGE_AUDIT.md).
