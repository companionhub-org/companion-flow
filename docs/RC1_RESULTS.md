# RC1 results — public engineering summary

10 December 2026 · Historical experiment. This is not the complete research report; the original report and development records are preserved separately.

- Q1 source regression: 633/633, including 40 private tests. Filtered RC1 staging regression: 593/593. These are overlapping historical suites, not additive counts.
- 12 synthetic tasks × 4 cases × 2 variants × 2 barriers: 192 matched Flow/JavaScript observations and 192 exact Flow trace replays.
- 21/48 baseline–mutation pairs differed at the first barrier and 35/48 at either barrier. Native Future Contracts reported 34 explicit differences and one inconclusive case. These are not comprehensive defect-detection scores.
- Median whole-suite runtime: Flow 69.565 ms, JavaScript 0.876 ms. The instrumentation differs: Flow builds full traces while the reference records selected observations only.
- Embedded Chromium: 12/12 examples, replay, project/trace round trip and tamper rejection. Direct hosted origin and persistence were not verified.

The cases and reference implementation were prepared within the same development effort, not by independent external authors. No human productivity, external adoption or general performance advantage was established. The staging rerun was internal, not independent validation.

See `research/release-rc/` for the executable benchmark and reproduction notes.
