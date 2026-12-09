---
name: d15-code-review
description: Review an immutable supplied artifact independently along two axes.
---
# code-review | D15 research adaptation

Review an immutable supplied artifact independently along two axes.

## Procedure

1. Pin the exact artifact/revision/digest and confirmed specification; keep standards separate from spec coverage.
2. Compare each observable requirement with current artifact and supplied actual test evidence; identify a concrete issue or limit, not stylistic speculation.
3. Check documented project standards, unnecessary duplication, naming and scope separately; heuristics are not hard failures unless contracted.
4. Return typed PASS or FAIL, exact artifact revision/digest, findings with criterion/counterexample and severity. Do not edit the artifact or delegate review. Missing or incorrect evidence cannot become PASS.

## Applied checks
Read the sibling CHECKS.md example and checklist if you are explicitly authorized to read this package. Use it only for the supplied ordinary local fixture. Return evidence in the receiving task's contract. No new agent delegation, commands other than exact approved package reads, file changes, network, publishing, or tracker actions are authorized by this Skill.
