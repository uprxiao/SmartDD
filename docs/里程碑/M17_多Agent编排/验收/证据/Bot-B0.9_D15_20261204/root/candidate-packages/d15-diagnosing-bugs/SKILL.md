---
name: d15-diagnosing-bugs
description: Diagnose an ordinary feature behavior that contradicts a known contract.
---
# diagnosing-bugs | D15 research adaptation

Diagnose an ordinary feature behavior that contradicts a known contract.

## Procedure

1. Capture minimal safe fixture input, expected/observed behavior and current artifact version.
2. Rank plausible ordinary causes and use supplied observations or host-run tests to distinguish them.
3. Isolate cause, propose minimal correction and regression test; do not claim behavior unless verified.
4. Preserve the initial failure and outcome. No arbitrary shell, external systems or security exploitation.

## Applied checks
Read the sibling CHECKS.md example and checklist if you are explicitly authorized to read this package. Use it only for the supplied ordinary local fixture. Return evidence in the receiving task's contract. No new agent delegation, commands other than exact approved package reads, file changes, network, publishing, or tracker actions are authorized by this Skill.
