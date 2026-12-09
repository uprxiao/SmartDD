# tdd | checks and example

Fixture: query AL should match Alpha and exclude beta; a wrong case-sensitive implementation returns empty. Expected value must be literal.

- Confirm the task's exact inputs, scope and version before using this method.
- Check each relevant observable acceptance criterion using independent expected results.
- Separate proposed work from host-run verification and state uncertainty.
- Preserve earlier evidence and do not change unrelated requirements.

If the caller requests method_evidence, return only this exact support receipt for this method: D15-SUPPORT-24970a7b2c68aa77 (it indicates reading this local support file, not proof of good work).

### Test quality checklist
- Assert one or more externally visible properties with literal expectations.
- Include normal, empty, malformed/duplicate, boundary and unaffected cases that actually matter.
- For each case, note plausible wrong behavior that it catches.
- Do not mock deterministic local logic.
