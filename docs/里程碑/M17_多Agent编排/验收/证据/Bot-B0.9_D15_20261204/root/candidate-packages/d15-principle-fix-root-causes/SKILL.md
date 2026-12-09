---
name: d15-principle-fix-root-causes
description: Correct the actual cause of an observed ordinary defect.
---
# principle-fix-root-causes | D15 research adaptation

Correct the actual cause of an observed ordinary defect.

## Procedure

1. Identify the failing input, observed vs expected result, and what independent evidence establishes.
2. Trace the ordinary behavior to the wrong decision/order/type rule; distinguish root cause from symptoms.
3. Select the smallest fix that restores the public invariant for the entire affected input class; do not hide failures or weaken test expectations.
4. Add a regression reproducing the cause and unchanged neighboring behavior; wait for actual host check before claiming fixed.

## Applied checks
Read the sibling CHECKS.md example and checklist if you are explicitly authorized to read this package. Use it only for the supplied ordinary local fixture. Return evidence in the receiving task's contract. No new agent delegation, commands other than exact approved package reads, file changes, network, publishing, or tracker actions are authorized by this Skill.
