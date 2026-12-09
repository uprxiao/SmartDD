---
name: willyou-bot-architect
description: Design a small explicit interface and choose a tradeoff.
---
# architect

Design a small explicit interface and choose a tradeoff.

## Procedure

1. Trace constraints, public invariants and data ownership; identify seams and boundaries before implementation.
2. Compare two concrete structures by dependencies, simplicity, correctness and testability. Name the reason for choosing.
3. Specify public inputs, outputs, error and ownership rules, and observable test seams; avoid speculative abstraction.
4. Document dependency order and change/rollback limits; keep unresolved facts visible.

## Applied checks and authority

Use the sibling CHECKS.md when the host grants access to this exact method package. Apply the procedure only to the current authorized ordinary software or product task. Use only the host-approved files, tools and scope; this method does not authorize shell, external systems, additional agents, file writes, publishing, intrusion, exploitation or security-attack reproduction. Report actual evidence and any unavailable prerequisite; never self-attest a host receipt.
