---
name: d15-tdd
description: Propose and use independent behavior-first red/green tests.
---
# tdd | D15 research adaptation

Propose and use independent behavior-first red/green tests.

## Procedure

1. State the approved public interface and slice; write a behavior case with a known literal expected value independent of implementation.
2. Ensure tests distinguish correct behavior from plausible wrong versions, including normal success and meaningful boundary/negative rules.
3. For an existing defect use the supplied failing evidence; reason which prior behavior fails and why, then propose the smallest repair.
4. Test through public behavior, no private internals; mock only external boundaries not controlled logic.
5. Distinguish proposed red/green from observed host execution. A passing assertion that recomputes the implementation is not evidence.

## Applied checks
Read the sibling CHECKS.md example and checklist if you are explicitly authorized to read this package. Use it only for the supplied ordinary local fixture. Return evidence in the receiving task's contract. No new agent delegation, commands other than exact approved package reads, file changes, network, publishing, or tracker actions are authorized by this Skill.
