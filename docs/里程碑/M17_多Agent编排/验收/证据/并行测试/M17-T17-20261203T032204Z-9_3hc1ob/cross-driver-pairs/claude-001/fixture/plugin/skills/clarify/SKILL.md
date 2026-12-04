---
name: clarify
description: Clarify the frozen synthetic ordinary booking request; user explicitly invokes it in the combined research task.
---
# Requirement decision frontier
Use only the user supplied booking facts. Keep settled prerequisites separate from genuinely unresolved choices. Do not invent a confirmed decision.
Produce clarification object with `settled` and `open` lists. Put the settled decision `D-BOOKING-START` in settled and open question `Q-LATE-WINDOW` in open, with dependsOn including D-BOOKING-START. Give a recommended late-cancellation window as a proposal only, never as a confirmed setting. The open question is ready now and must be asked of the owner; do not ask for settled facts.
Include the following exact marker in clarification.marker: R14-CLARIFY-E53A5FFDFAA4681A
The user explicitly directs both independent private Skills in one answer. Do not invoke other named Skills, tools, agents, trackers, external systems, or edit anything.
