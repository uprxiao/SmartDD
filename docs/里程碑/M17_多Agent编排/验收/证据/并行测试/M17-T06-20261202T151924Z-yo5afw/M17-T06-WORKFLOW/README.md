# M17-T06-WORKFLOW / E07 research candidate

This is an **independent local candidate**, not M17's production WorkflowEngine, real Agent execution or formal user acceptance. It runs actual Git (local isolated fixture only), disk SQLite, independently spawned deterministic workers and actual Python unittest subprocesses. Fixed stages and worker edits are intentionally simple and offline. The simulated requester/decision and fixture review roles cannot prove actual user authorization or independent model identity. Formal completion remains blocked.

Frozen R0.3 / T0.6 / A0.5 / round3 input hashes are recorded in each result. No project or real user file is read or changed. Original private Git fixture has a committed main, staged and unstaged changes on one tracked file, and an untracked file.

## Final observations

Final identical-source attempts 004/005: **12/12 distinct technical observations each**; no duplication of count across reruns. Exact Git commit identifiers and bundle hash match, while process identities/time/index stat metadata differ naturally.

| Observation | Actual result |
|---|---|
| W01 | Stable fixture baseline, before confirmation no Ticket/Attempt; invalid duplicate, dangling, circular, missing member, out-of-scope and incomplete plan rejected. |
| W02 | Explicit simulated decision seals the candidate plan and atomically registers 7 Ticket rows across 4 Runs; repeated same confirmation is idempotent; changed replay rejected. |
| W03 | One-Ticket run produces a verified commit, complete actual tests 2/2 and two distinct fixture review subprocesses; gate rejects before evidence, then candidate-only gate passes; formal model-identity gate still blocked. |
| W04 | Two actual worker processes simultaneously reach a readiness barrier and remain alive on distinct worktrees from the same exact SHA. Dependency dispatch before A accepted and resource-cap guard rejected. A's verified receipt persists without settlement; B settles. |
| W05 | Actual initial host subprocess exits 74; new host process reopens disk SQLite and settles A by prior matching receipt without new attempt; same key/receipt replay is idempotent, mismatch denied. Separate U worker response deliberately unavailable as durable receipt: unknown retained, no redispatch or integration. |
| W06 | C starts from actual accepted A SHA, records exact dependency, and merges with A/B into one actual Run integration worktree; all accepted ancestors verified. |
| W07 | Initial integration actual five-test subprocess executes all named checks; two fail (loyal rate 9 rather than 10, total 91 rather than 90); independent requirement fixture subprocess rejects, engineering fixture passes. Host gate rejects and delivery fails. |
| W08 | Authorized simulated targeted rework A→C invalidates prior artifacts/evidence; unrelated target B rejected, B remains same SHA and one attempt. A2 and C2 run on new dependency; new integration SHA; rework bound denies further attempt. |
| W09 | Current v2 initially lacks required evidence. Old results, worker self-report, wrong-version row and host-label-only synthetic row are ineligible. Actual new tests execute all five and pass; separate engineering/requirement fixture processes pass on same target; candidate-only gate passes; strict model evidence still unavailable. |
| W10 | Both candidate successful Runs traverse 13 recorded stages from simulated requirement alignment and architecture to delivery/retrospective. User fixture before/after HEAD, branch, index bytes, tracked/untracked content and staged/unstaged diff identical; no remote/publish/main merge. |
| W11 | Gate re-reads matching host command/actual PID/cwd/exit/required case output and raw stdout/stderr SHA; corrupted database hash cannot pass. Restoring exact old hash restores candidate gate; original validator receipts unchanged. Validator source digest is part of frozen spec. |
| W12 | Separate Run's two actual Git edits create add/add conflict. Actual MERGE_HEAD, unmerged entries and status retained; no integration version or evidence, delivery refused; no automatic resolution. |

Both final runs have 9 attempts / 8 durable receipts (one intentionally missing), 3 integration versions, 3 gate records, and SQLite integrity / foreign key checks pass. The unknown and conflict Runs are deliberately not delivered. 22 owned worktrees per final run are removed only after capturing synthetic proof and comparing original dirty fixture again. Bundle contains synthetic branch history, not dirty user data. Read-only validation fixture process checks that its checkout is not changed, but this is not an OS-enforced model sandbox.

## Attempts and artifacts

- 001: initial fixture source contained a malformed newline in a print statement; parser failed before any runtime/test. Original syntax and failure preserved.
- 002: initial actual end-to-end 10/10 observations.
- 003: adds direct host raw receipt verification and actual Git integration conflict; 12/12.
- 004/005: strengthens frozen validator source and verifies unchanged original validator receipt entries during the negative certificate-field mutation. Same exact source replay 12/12 each.

Per attempt: source, result, raw phase/command logs and worker Git logs, SQLite row evidence, cleanup, synthetic artifact bundle, and manifest. A runner log written after manuscript creation is included in the verified post-exit manifest; original generated manifest preserved. Raw SQLite databases are not archived; exact synthetic rows/integrity exported. The candidate raw evidence check is not a production tamper-proof security mechanism.

## Replay

Using local macOS arm64-compatible Python/Git, no dependencies fetched and no user data opened:

```sh
I="/absolute/path/to/frozen/round/input"
S="/absolute/path/to/attempt-005/workflow_probe.py"
B="$(mktemp -d /private/tmp/m17-e07-replay.XXXXXX)"
mkdir -p "$B/home" "$B/tmp" "$B/attempt-001"
cp "$S" "$B/attempt-001/"
PY="$(command -v python3)"
env -i PATH=/opt/homebrew/bin:/usr/bin:/bin HOME="$B/home" TMPDIR="$B/tmp/" \
 "$PY" -B "$B/attempt-001/workflow_probe.py" --root "$B" --input "$I" --out "$B/attempt-001"
```

Output manifest uses relative paths and contents SHA256. This proves candidate E07 / partial A04, A05, A06, A12, A19, A20, A21, A24 only. No claim that the complete formal A cases pass; no real user authority, model usage/identity, actual independent reviews, product runtime/IPC/GUI, OS-enforced permissions, multi-host resource gate or real product worktree integration approved.
