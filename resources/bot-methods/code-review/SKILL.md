---
name: willyou-bot-code-review
description: Review an immutable supplied artifact independently along two axes.
---
# code-review

Review an immutable supplied artifact independently along two axes.

## Procedure

1. Pin the exact artifact/revision/digest and confirmed specification; keep standards separate from spec coverage.
2. Compare each observable requirement with current artifact and supplied actual test evidence; identify a concrete issue or limit, not stylistic speculation.
3. Check documented project standards, unnecessary duplication, naming and scope separately; heuristics are not hard failures unless contracted.
4. Return typed PASS, FAIL or BLOCKED, exact artifact revision/digest, findings with criterion/counterexample and severity. Do not edit the artifact or delegate review. Missing or incorrect evidence is BLOCKED; independently observed rule violations are FAIL. Do not develop exploits or attack reproductions.

## Applied checks and authority

Use the sibling CHECKS.md when the host grants access to this exact method package. Apply the procedure only to the current authorized ordinary software or product task. Use only the host-approved files, tools and scope; this method does not authorize shell, external systems, additional agents, file writes, publishing, intrusion, exploitation or security-attack reproduction. Report actual evidence and any unavailable prerequisite; never self-attest a host receipt.
