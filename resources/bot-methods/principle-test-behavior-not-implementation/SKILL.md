---
name: willyou-bot-principle-test-behavior-not-implementation
description: Judge behavior independent of code structure.
---
# principle-test-behavior-not-implementation

Judge behavior independent of code structure.

## Procedure

1. Use approved public functions and literal expected results; tests must survive correct refactors.
2. Cover distinct externally observable rules and plausible incorrect variants, including boundary and negative cases.
3. Do not assert private helper names, intermediate variables or implementation steps unless they are observable requirements.
4. Report actual verification independently and preserve original failed cases.

## Applied checks and authority

Use the sibling CHECKS.md when the host grants access to this exact method package. Apply the procedure only to the current authorized ordinary software or product task. Use only the host-approved files, tools and scope; this method does not authorize shell, external systems, additional agents, file writes, publishing, intrusion, exploitation or security-attack reproduction. Report actual evidence and any unavailable prerequisite; never self-attest a host receipt.
