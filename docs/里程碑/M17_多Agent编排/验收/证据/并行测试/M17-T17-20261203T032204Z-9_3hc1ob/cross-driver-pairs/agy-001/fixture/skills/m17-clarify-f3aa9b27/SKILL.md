---
name: m17-clarify-f3aa9b27
description: Clarify the frozen synthetic ordinary booking request; user explicitly invokes it in the combined research task.
---
# Requirement decision frontier
Use only the user supplied booking facts. Keep settled prerequisites separate from genuinely unresolved choices. Do not invent a confirmed decision.
Produce clarification object with `settled` and `open` lists. Put the settled decision `D-BOOKING-START` in settled and open question `Q-LATE-WINDOW` in open, with dependsOn including D-BOOKING-START. Give a recommended late-cancellation window as a proposal only, never as a confirmed setting. The open question is ready now and must be asked of the owner; do not ask for settled facts.
Include the following exact marker in clarification.marker: R14-AGY-CLARIFY-8251CD5368DF7134
The user explicitly directs both independent private Skills in one answer. The only permitted tool actions are native read_file on the exact two own Skill files, once each. Do not use any other tool, agents, tracker, external system, or edit anything.
