# M17-T07-CONFIG — actual SQLite candidate configuration domain

**Scope:** Pre-development research, not M17 production implementation or release migration. Uses actual frozen HEAD SmartDD migration runner and all 43 SQL files; the only adaptation is literal Vite raw-glob and journal imports with TypeScript transpilation of the unmodified migration function body. Runs with installed Electron-as-Node / better-sqlite3 on macOS arm64. All databases, projects, profile/model/provider rows and local Skill contents are synthetic private fixtures; no user data, actual model, account, credentials, network or GUI.

Candidate configuration domain includes stable Role identities and append-only RoleRevision, Team revision CAS, Members with actual base profile references and append-only MemberRevision, role assignments constrained by composite team/member identity and at most one default, immutable official WorkflowDefinition and copied custom revisions, role/member/node Skill references and required project Skill policy on real registry/project rows, actual run snapshot/selected binding/operation receipt in one transaction. Historical run data protected by database constraints/triggers. Candidate starts are not actual Agent tasks.

## Unique observations

Final attempts 004/005 same exact source plus independent archived replay, each **15/15** unique tests passed. The candidate catalog, two frozen Run hashes and exact receipts match across independent runs. Distinct private root paths mean old base DB hashes naturally differ; each run verifies exact rollback/reopen equality inside its own database.

| Check | What the experiment actually verifies |
|---|---|
| C01 | 43 genuine base migrations, actual 5 profile/provider/tool records, 7 registry + version/Skill fixtures, real project and old task row. |
| C02 | Genuine migrator late SQL fail and late receipt fail both roll back schema/data/ledger exactly; successful additive migration applied once, all old rows/objects and ledger prefix preserved, SQLite sequence increments only as expected for ledger. |
| C03 | 2 teams / 7 members, same member can be candidate for two roles, unique (team, role) default, rejection of duplicate default, cross-team member and unknown role through SQLite constraints. |
| C04 | Actual transactional default switch, invalid candidate and stale team revision rejected; original default remains on failed transaction. |
| C05 | Official template graph immutable (no update, new official revision or delete); custom local copy references source revision, initial graph hash matches; structural whitelist excludes account/Profile/private-path fields; explicit Profile field rejected with no saved row. |
| C06 | Valid two-start DAG joined at delivery; twelve negative graph cases reject duplicate/self/dangling/cycle/start and completion/stranded/deleted reference/implicit downstream root/unknown role/duplicate review slot; explicit rewire persists without implicit new start. |
| C07 | Same saved graph on two different teams; actual stored member selections at node/role/default precedence and distinct review slots, duplicate default review member rejected. |
| C08 | Unknown/cross-team member, unused explicit choice, disabled role/member, missing default, command pending/logged out/tool missing/model absent/capability proof unavailable/read-only unproved and strict physical identity unknown all rejected; no candidate fallback. |
| C09 | Four local Skill scopes (role/member/node/mandatory project), stable ID dedupe and scope provenance, current version + actual file hash; same-name conflicts, wrong runner, disabled/absent/invalid, mandatory disabled and unpublished changed file blocked. |
| C10 | Actual SQLite immediate acceptance stores snapshot, selected binding rows and one receipt atomically. Injected failure rolls back all three; stale provider configuration rejected; same operation idempotent; conflicting operation payload rejected. |
| C14 | Between preflight and start, actual local Skill version/file update and changed profile args (without depending on timestamp) alter digest and reject stale accepted signature; no new rows, original snapshot unchanged. |
| C15 | Ordinary session-only candidate strategy can preselect two distinct members reporting same model alias; exact strict-model definition still rejects unknown identity even when caller includes attempted weaker strategy. No actual session/model independence claimed. |
| C11 | New custom definition/role/member/provider/Skill revision saved and selected in second run; old run, bindings, actual frozen Skill content and hashes remain exactly equal; official immutable source unchanged. |
| C12 | SQL rejects editing/removing referenced revisions, team/profile/Skill, unlinking saved Skill refs, changing/removing immutable run snapshot/bindings/receipts; archived/disabled definition/team blocks new preflight without losing history. |
| C13 | Two actual SQLite connections: old observed team revision CAS cannot overwrite newer default; close/reopen whole DB equality, frozen history and exact idempotent receipt preserved; genuine old migration version rejects newer ledger. Integrity and FK checks pass. |

## Attempts

- 001: C01 passed. C02 comparison incorrectly included new auto-generated indexes (sqlite_autoindex_r5_*); fixture observation failure, not a candidate SQL migration failure.
- 002: fixed autoindex classification. C02 comparison incorrectly treated the expected migration ledger sqlite_sequence increment as change to old application data. Also strengthened deletion protection. Both negative migration transactions had already rolled back before this observation mismatch. Original raw output/source/result retained.
- 003: corrected comparison to check both exact old schema/data and exact expected ledger/sequence increment; 13/13.
- 004: add C14/C15, include actual Profile command and provider configuration bytes in private digest (not raw snapshot), protect saved Skill refs. 15/15.
- 005: same exact source+SQL, new private HOME/TMP and runtime; 15/15. Catalog/receipts equal to 004. replay.sh independently executed in a new private root, also 15/15; evidence in replay-attempt, original private replay root cleaned.

## Replay

From the archived group folder:

    bash replay.sh /absolute/path/to/SmartDD /absolute/path/to/round/input

It resolves frozen source from HEAD 0fb65a2cd972a753c5fe87bb8611605684d72bf7 in the supplied local git repository and compares all 45 source hashes to the archived list. It copies the exact final candidate SQL and probe into a new private root with fresh runtime/DB, uses currently installed matching Node/Electron dependencies (versions retained in results), verifies frozen research input SHA256 and never opens the user's real DB. Result and cleanup are saved in the newly created private root. No dependency fetch.

## Boundary still to close

SQL/host domain candidate not final DDL nor integrated into actual production services. Synthetic access/model proof table is a contract fixture, not attestation; strict model identity and actual Skill loading/OS tool enforcement not proven. Actual mandatory project policy/default/role permission definitions and UI editing semantics still need product review. Candidate uses conservative history-preserving FK/append-only behavior; real delete/archive lifecycle, actual application migration gate and all real writer integration remain open. Preflight file bytes/hash are real private files; no atomic file-version publication against a concurrently editing outside process is proven (production should materialize and revalidate exact immutable content). Template explicit structure is clean; arbitrary text cannot be declared free of secrets simply by fields. Formal acceptance: 0.
