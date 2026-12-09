---
name: d15-architect
description: Design a small explicit interface and choose a tradeoff.
---
# architect | D15 research adaptation

Design a small explicit interface and choose a tradeoff.

## Procedure

1. Trace constraints, public invariants and data ownership; identify seams and boundaries before implementation.
2. Compare two concrete structures by dependencies, simplicity, correctness and testability. Name the reason for choosing.
3. Specify public inputs, outputs, error and ownership rules, and observable test seams; avoid speculative abstraction.
4. Document dependency order and change/rollback limits; keep unresolved facts visible.

## Applied checks
Read the sibling CHECKS.md example and checklist if you are explicitly authorized to read this package. Use it only for the supplied ordinary local fixture. Return evidence in the receiving task's contract. No new agent delegation, commands other than exact approved package reads, file changes, network, publishing, or tracker actions are authorized by this Skill.
