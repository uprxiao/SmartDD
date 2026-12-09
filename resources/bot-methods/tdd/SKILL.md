---
name: willyou-bot-tdd
description: Propose and use independent behavior-first red/green tests.
---
# tdd

Propose and use independent behavior-first red/green tests.

## Procedure

1. State the approved public interface and slice; write a behavior case with a known literal expected value independent of implementation.
2. Ensure tests distinguish correct behavior from plausible wrong versions, including normal success and meaningful boundary/negative rules.
3. For an existing defect use the supplied failing evidence; reason which prior behavior fails and why, then propose the smallest repair.
4. Test through public behavior, no private internals; mock only external boundaries not controlled logic.
5. Distinguish proposed red/green from observed host execution. A passing assertion that recomputes the implementation is not evidence.

## Applied checks and authority

Use the sibling CHECKS.md when the host grants access to this exact method package. Apply the procedure only to the current authorized ordinary software or product task. Use only the host-approved files, tools and scope; this method does not authorize shell, external systems, additional agents, file writes, publishing, intrusion, exploitation or security-attack reproduction. Report actual evidence and any unavailable prerequisite; never self-attest a host receipt.
