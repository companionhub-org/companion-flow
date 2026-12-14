# RC2 results — public engineering summary

12 December 2026 · Historical Linux x64 experiment. This is not the complete research report; the original report and development records are preserved separately.

RC2 reduces copying and canonical encoding costs while preserving the existing trace format. The shipped regression suite passed 597/597 tests. The private pilot suite did not complete; no result is claimed for it.

| Operation | RC1 median (ms) | RC2 median (ms) |
| --- | ---: | ---: |
| Full trace | 63.896 | 39.968 |
| Full trace replay | 114.358 | 90.787 |
| Native Future Contracts | 218.872 | 92.016 |
| Fresh branching | 122.361 | 56.490 |
| Shared branching | 45.120 | 28.747 |

- The 32-alternative branching workload used 189 dispatch transitions with shared prefixes rather than 1,008 with fresh execution (81.25% fewer). Shared branching existed before RC2.
- Application source for 12 small synthetic tasks: 1,330 bytes in Flow, 1,603 bytes in the specific JavaScript implementation (17.0% smaller). Infrastructure was excluded; changed-source edits did not establish an advantage.
- Native analysis: 192 matched full trace comparisons, 192 historical replays, 192 matched JavaScript projections, 96 matching native results and 32 matching branch traces. Counts overlap.

The reference was developed within the same development effort, not independently by external authors. JavaScript observation-only execution remained faster; instrumentation is not equivalent. No independent validation, human productivity study, general performance superiority or scientific novelty is established. RC2 physical M1 qualification was not performed.

See `research/performance/PROTOCOL.md` and `research/performance/results/paired-benchmark.json`.
