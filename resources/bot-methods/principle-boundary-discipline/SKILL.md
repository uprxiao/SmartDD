---
name: willyou-bot-principle-boundary-discipline
description: Keep data and behavior contracts at the actual public boundary.
---
# principle-boundary-discipline

Keep data and behavior contracts at the actual public boundary.

## Procedure

1. Define input shapes and allowed values; recognize type edge cases such as booleans versus integers, missing fields and sentinels.
2. Specify normal, empty, invalid and error outputs; ownership and non-mutation are observable obligations.
3. Do not expose internals or permit unrequested effects; preserve deterministic ordering and explicit error behavior.
4. Give concrete tests at the public boundary and respect unchanged semantics.

## Applied checks and authority

Use the sibling CHECKS.md when the host grants access to this exact method package. Apply the procedure only to the current authorized ordinary software or product task. Use only the host-approved files, tools and scope; this method does not authorize shell, external systems, additional agents, file writes, publishing, intrusion, exploitation or security-attack reproduction. Report actual evidence and any unavailable prerequisite; never self-attest a host receipt.
