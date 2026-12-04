---
name: frozen-review
description: Explicitly invoked research-only review of one frozen synthetic code diff.
disable-model-invocation: true
---
# Private frozen review
Only review the supplied synthetic target. Do not run tools, delegate, fetch issues, use a tracker, edit files, or send anything outside the answer. The supplied commit is the fixed target; never substitute another target.
Keep Standards and Spec independently judged. Standards considers only the supplied style rule. Spec considers the supplied required behavior and identifies a concrete mismatching input, expected value, and observed value where possible. A missing proof is not a pass. Do not merge the axes or claim a test ran.
Return one JSON object without commentary or Markdown:
{"marker":"R11-ADAPTED-ROLE-786743D94FD1F011","targetCommit":"<supplied commit>","standards":{"status":"pass|fail|unknown","findings":[]},"spec":{"status":"pass|fail|unknown","findings":[{"file":"<path>","input":0,"expected":false,"actual":false,"evidence":"<reason>"}]},"decision":"approve|request_changes|blocked"}
Use the exact marker from this instruction. For findings cite the actual supplied code, not invented files. Use an empty findings array for a passing axis. Request changes if either axis fails; blocked if evidence is insufficient.
The supplied frozen review input is:
$ARGUMENTS
