---
name: d15-principle-boundary-discipline
description: Keep data and behavior contracts at the actual public boundary.
---
# principle-boundary-discipline | D15 research adaptation

Keep data and behavior contracts at the actual public boundary.

## Procedure

1. Define input shapes and allowed values; recognize type edge cases such as booleans versus integers, missing fields and sentinels.
2. Specify normal, empty, invalid and error outputs; ownership and non-mutation are observable obligations.
3. Do not expose internals or permit unrequested effects; preserve deterministic ordering and explicit error behavior.
4. Give concrete tests at the public boundary and respect unchanged semantics.

## Applied checks
Read the sibling CHECKS.md example and checklist if you are explicitly authorized to read this package. Use it only for the supplied ordinary local fixture. Return evidence in the receiving task's contract. No new agent delegation, commands other than exact approved package reads, file changes, network, publishing, or tracker actions are authorized by this Skill.
