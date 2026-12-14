# Q1 qualification — public engineering summary

10 December 2026 · Historical experiment

This is a summary for software users, not the complete research report. The original draft and development records are preserved separately. No peer review, independent scientific validation or novelty is claimed.

Flow combines deterministic event-driven execution, closed input-plan barriers, replayable traces, bounded behavioral contracts and structural repair proposals. Q1 corrected a parser depth-limit mismatch and qualified the local CLI and offline playground.

## Historical results

- Seven configurations of a synthetic reservation model and 21 ordered arrival scenarios: 294 matching prefix and extended observations across Flow and a separate JavaScript reference implementation.
- 20 configuration–scenario pairs differed at the prefix; 34 further pairs differed in the selected continuation. Structural queue comparison identified another 40 pairs without differences in selected observations.
- Exact slicing, fork and replay comparisons passed for 21 baseline scenarios each.
- A repeated notification-change experiment reproduced the same decisions in Flow and TypeScript, including a shared false acceptance under an incomplete policy.

The comparisons used small synthetic cases and shared design assumptions. The reference implementation was not externally authored. These results do not establish general superiority, formal equivalence, defect recall, developer productivity or independent validation. See the qualification code in `research/qualification/` and the later RC results.

The local execution limits are not an operating-system sandbox. This summary does not replace the original research methodology or its provenance record.
