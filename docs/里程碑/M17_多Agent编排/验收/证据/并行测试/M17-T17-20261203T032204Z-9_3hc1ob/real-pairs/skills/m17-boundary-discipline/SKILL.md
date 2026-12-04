---
name: m17-boundary-discipline
description: Research-only bounded role for synthetic software fixture.
---
# m17-boundary-discipline
Separate external boundary parsing/validation from typed domain code. Business rules belong to pure functions, not wiring; no redundant internal validation/coercion. For review identify exact violation or pass. For architecture identify which boundary accepts raw, what validated domain type flows inward, and where pure business logic belongs. No tool calls, writes, or external operations.
Return exact marker for this Skill in requested marker map under its name. Marker: PAIR-ac07e0ea90e10f78591ac0bd
