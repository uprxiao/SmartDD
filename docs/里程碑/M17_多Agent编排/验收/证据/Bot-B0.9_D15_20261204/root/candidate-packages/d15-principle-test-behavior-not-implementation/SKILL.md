---
name: d15-principle-test-behavior-not-implementation
description: Judge behavior independent of code structure.
---
# principle-test-behavior-not-implementation | D15 research adaptation

Judge behavior independent of code structure.

## Procedure

1. Use approved public functions and literal expected results; tests must survive correct refactors.
2. Cover distinct externally observable rules and plausible incorrect variants, including boundary and negative cases.
3. Do not assert private helper names, intermediate variables or implementation steps unless they are observable requirements.
4. Report actual verification independently and preserve original failed cases.

## Applied checks
Read the sibling CHECKS.md example and checklist if you are explicitly authorized to read this package. Use it only for the supplied ordinary local fixture. Return evidence in the receiving task's contract. No new agent delegation, commands other than exact approved package reads, file changes, network, publishing, or tracker actions are authorized by this Skill.
