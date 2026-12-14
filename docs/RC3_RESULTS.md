# RC3 results — public engineering summary

12 December 2026 · Historical Linux x64 experiment (Node 22.16.0, TypeScript 5.8.3, Python 3.13.5). This is not the complete research report; the original report and development records are preserved separately.

RC3 adds textual lazy conditionals, bounded stage advancement, local Change Audit and verified source-local repair proposals, without replacing the existing runtime.

- 607/607 shipped regression tests passed in RC3. The later December 13 maintenance suite passed 610/610; these are not additive counts.
- In four synthetic domain models, shared-prefix Change Audit executed 2,232 work units versus 3,792 for fresh execution (41.1% fewer); median speedup was 1.45×.
- Four seeded regressions received four accepted single-site repair proposals while preserving the intended edit. The proposals were checked against the specified finite test suites.
- Embedded Chromium smoke: 16 examples and replay, import/export, tamper rejection and bounded execution checks; no page errors or external HTTP(S) requests in that check.

The four models were inventory, service queue, energy and learning, with six continuations sharing two closed stages. The JavaScript reference was prepared during the same development effort, not by external authors. Cases were curated rather than held out. Two warmups and seven measured repetitions were used in rotating order. JavaScript remained faster and its application source was shorter in these models. No general repair guarantee, defect recall, productivity advantage, independent validation or scientific novelty is established. No human study or external user study was conducted. Hosted browser and physical M1 RC3 qualification were not performed.

See `research/change-audit/` for code, fixtures and raw benchmark evidence. CLI execution is for trusted local inputs; runtime budgets are not operating-system isolation.
