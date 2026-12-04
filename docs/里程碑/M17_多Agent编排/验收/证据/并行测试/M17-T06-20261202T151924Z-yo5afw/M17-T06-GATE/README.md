# M17-T06-GATE — actual persistent coordinator gate & candidate maintenance ownership

**Scope:** Pre-development technical experiment; not a product M17 workflow, not an actual dual Electron GUI App, not a production DB migration, no outside model, network, credentials, or daily data.

The actual existing **application-domain** `withCoordinatorLock` (persistent SQLite `BEGIN EXCLUSIVE` plus immutable gate inode and owner record), `sameGateBinding`, `ApplicationError` and `MacProcessIdentityReader` are frozen from production HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7`. Existing Electron 42.11.14 as Node/better-sqlite3 and native helper run on macOS arm64. TypeScript transpileModule compiles the unmodified source inputs; only emitted module alias `@shared/applications` is resolved to the private compiled shared path. No production source file is changed. Frozen source/helper/compiled hashes preserved. All databases are newly created minimal SQLite fixtures.

## Main result

Final attempts **004 and 005**, same probe source, separate HOME/TMP and newly created runtime roots, actual child processes: **12/12 unique technical checks each**. Final process IDs and inodes naturally differ; normalized invariants identical. No formal user-visible acceptance case is marked passed.

| Check | Real observation and boundary |
|---|---|
| G01 | Existing production gate holds actual lock and fixture DB; exact native birth identity matches owner record. A read-only `lsof` observation is narrowed to this experiment's exact owned PID and two fixture paths, matching both held path/inode pairs. Existing `sqliteFiles` helper correctly returns an empty list here because its native allowlist covers named Codex SQLite state files, not arbitrary DBs. |
| G02 | Actual competing child gets `RESOURCE_BUSY` while the old owner holds both connections, never enters action; schema 43 and old rows, owner, receipts and writes unchanged. |
| G03 | Actual waiting child cancellation returns `CANCELED` and leaves existing live owner and DB snapshot untouched. |
| G04 | Waiting host acquires only after orderly old owner closes DB and releases the **same** persistent gate inode, new epoch increases, old native birth identity stopped. |
| G05 | Actual candidate transactional stale-epoch callback denied, no row mutation; new owner migrates schema 43→44 with candidate add-table DDL, preserves old rows, closes owner directory and leaves persistent gate inode intact. |
| G06 | Fixture active attempt stores a separate accepted-operation receipt and an independently spawned, exact local actor identity. Old host's clean exit during active attempt is refused; competing real child still blocked. |
| G07 | Actual exact old host SIGKILL releases kernel lock and leaves directory/receipt. Original attempt remains running on disk until a replacement acquires the same gate and proves old native identity stopped; candidate then marks unknown. Independently spawned actor still running. |
| G08 | Unknown attempt blocks migration, new dispatch and stale epoch mutation; old schema 43/data unchanged. |
| G09 | Wrong identity receipt refused. Matching separately committed dispatch receipt yields only dispatch-confirmed; missing terminal proof and unresolved attempt keep maintenance blocked. |
| G10 | Separate actual fixture proof subprocess commits matching terminal receipt. While original bound actor still running, candidate refuses terminal reconciliation (`WORKER_NOT_DRAINED`). After exact actor stops, candidate reconciliation succeeds, then migration succeeds; exactly one original attempt and old history remain. Synthetic fixture terminal proof is not real model/business acceptance. |
| G11 | Clean recovered owner closes gate; another fresh host sees version 44 and original completed receipt, then exits leaving identical gate inode. |
| G12 | Two real processes racing a previously nonexistent gate enter sequentially with epoch 1 then 2; loser does not enter while first still owns gate; gate inode is identical; both cleanly exit. |

## Attempts and actual limitations

- 001: 11/11 first execution. The source lacked independent actor/cold-gate race extensions.
- 002: extended fixture first check incorrectly expected production `sqliteFiles` helper to report arbitrary SQLite filenames. Actual returned []; the native helper expressly filters known native Codex DB names. This was a **fixture evidence expectation error**, not product failure or successful gate result. First check failed; exact owned child terminated, runtime removed. Original red trace retained.
- 003: replaced unsuitable probe expectation with narrow, read-only actual file identity observation, added cold-start contention and actual actor-drain boundary; 12/12.
- 004 and 005: identical source strengthened exact held-FD path/inode pairing, clean-close refusal with unresolved receipt, all subprocess birth observations and frozen source checks; each 12/12.

The gate proves exclusion of **compliant peers only**. Every supported agent host/writable DB connection must participate in the same identity-scoped gate **before opening** its writable DB, and hold it until exact close; migration ownership and old version admission must be designed at the actual host startup path. A stale epoch check only fences operations that enforce it; unrelated legacy/raw SQLite connections cannot be forcibly fenced by this application-domain gate. Prior round already showed old connections may execute compatible SQLite writes despite migration watermark. Gate recovery proves the previous compliant critical section ended, **not** that an external actor has drained or a business operation succeeded. The candidate persisted owner/epoch, worker/receipt and additive DDL contract is not the M17 production schema or real model integration.

The actual actor is independently spawned and explicitly tracked by the probe; no claim of real M17 Worker launch or business effect. No real Electron GUI App was started, so OS-level App single-instance integration remains untested. All child handles had exact observed birth identity on final runs and stopped, private runtime removed. No daily process enumeration or interaction.

## Replay

From a repository root with exactly the frozen HEAD files, installed compatible local dependencies, and the same built native helper, run:

```sh
bash replay.sh /absolute/path/to/SmartDD /absolute/path/to/round/input
```

Use this script in the archived group directory. It creates a newly isolated private runtime, verifies frozen inputs/source/helper hashes, and runs the same final candidate probe; no project files or daily data are opened/written. Original recorded outputs are retained separately.

The archived replay shell was itself executed from a newly created separate private root: 12/12, all exact children stopped, runtime and replay root removed after preservation of the independent result/trace/cleanup in `replay-check/`.
