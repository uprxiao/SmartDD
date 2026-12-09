# DEV15 · 独立 exact 回归 + DEV13 原全量失败分类

## 结论
- DEV15 冻结 272+19 全核，私有全4326路径与原冻结 bytes/symlink 完全一致；旧DEV14b 271+19 冻结亦全核，私有仅一个测试文件替换精确 raw body，未改旧生产。
- 原 raw corrected fixture 对旧生产实际 1 真产品红：persisted streamPartial=true 与原 nativeReceipt.complete=true 同时存在，旧错误确证 complete=true/other.pass；新冻结 exact 7/7，额外原A021 overlap scope 1/1，共8/8绿。
- A021/A038/A043/A042/A105/B080 均只报本地受测子域，无新增整例PASS；A043原28AC和真实native/独立专业QA未证。
- DEV13 broad 原 exit1 (217 files, 3489 tests, 3459绿/6红/24skip)；6红实际5迁移fixture预期落后、1冻结漏研究fixture；逐条 later targeted exact 均有绿证，仍不宣称最新DEV15全量通过。

## 各正式ID实际与缺项

### M17-A021 · U PASS scoped rules; I PARTIAL integrated Git + controlled M14 acceptance
1. Real original plan rejects unordered overlapping src scope (src/page.ts) and rejects ../out path; with explicit dependency the exact plan validates.
2. New integrated actual path runs current reviewed first result and downstream prepared input refs. Before real fast-forward integration of verified commit, actual beginDispatch throws 尚未实际集成; prepared remains, agent_tasks unchanged, 0 dispatch-intent.
3. After explicit local fixture ff merge, new actual original dispatch-intent includes canonical physical repoRoot and exact HEAD SHA, separate managed delegate creates real child worktree from exact verified SHA.
- 未证：No actual native provider launch or system write/ACL enforcement; current grouped tests only local U/I boundaries, not full real native execution.
- 证据：a021-original-scope-regression, final-exact-seven

### M17-A038 · U/I PARTIAL real Git/SQLite and M14 acceptance/reauthorization; native timing missing
1. Actual first local commit stored with M14GitArtifactAuthority, distinct controlled reviewer report PASS; downstream true candidate reservation after validated refs but dispatch rejects old real HEAD.
2. Actual local ff integration, dispatch binds exact base receipt; actual managed delegate stale source HEAD rejects before child or original receipt; current source accepts and real worktree content exact, no child native issue in fixture.
3. M14GitInputAuthority and M14ResourceAuthority original child guard denies altered physical registry old base even when HEAD includes right source; restores current proof, descendant HEAD with original correct base stays valid. Altered base to later commit mismatches original receipt; tampered original gitProof SHA rejected, exact restoration revalidates; leaves actual branches unchanged except explicit test merges.
- 未证：Native actual start time and actual end-to-end old-base output producer/review chain not witnessed; scripted M14 current bindings/controlled resource policy explicitly separate.
- 证据：final-exact-seven

### M17-A043 · PARTIAL actual local Git and exact state/controlled evidence, 28AC missing
1. Real local plan submission 10 negative live candidates: own producer, predecessor, no owner, ambiguous own write; missing local validation; absent independent review; incomplete integration refs; partial final criteria; final self-review/nonindependent owner; wrong integrated target. Specific diagnostics, valid corrected candidate only, 0 WorkRun before acceptance.
2. Actual isolated Storage commit physically missing future service.txt and absent Git tree. Complete authoritative evidence required; wrong missing identity refuses, untracked present physical service.txt after original commit rejects deferral, removing it restores true missing fact; no fake ACL claim.
3. When independent local failure evidence exists, ticket FAIL and reviewer cannot reserve. Qualified controlled defer alone returns WAITING, future cannot reserve before independently reviewed exact current artifact; independent review PASS yields ticket DEFERRED (not AC PASS), delivery false.
4. Actual private producer then integration commits, explicit local ff integration required before final target can start. Generic report and actual-test wrong old storage target fail to close (NOT_EXECUTED). Only exact current integrated target plus independent final validation evidence under controlled semantic authority yields test fixture PASS/delivery ready; ticket retains DEFERRED, loss of retained evidence blocks delivery.
- 未证：Historical original 28 mandatory acceptance criteria not all executed; fixture only 2 criteria and harmless three committed files, semantic authority and reviewer are controlled; no real autonomous model/true native independent QA; no full contract pass or native proof.
- 证据：final-exact-seven

### M17-A042 · PARTIAL retained raw operation status guard repaired
1. Same exact raw input host stored nativeReceipt.complete=true and streamPartial=true. DEV14b falsely complete=true/other.pass; DEV15 raw current marks complete=false/other.unknown.
2. Original native raw exit17 complete >1.1MB, zero exit raw other.pass not professional criterion; incomplete output/truncated and contradictory stream raw unknown. Wrong actor/turn denied; persisted raw altered/restore current verification; completed assistant text not Gate PASS.
- 未证：Controlled native event and semantic fixture not real provider, actual independent current formal tests/UI/E not run.
- 证据：old-raw-exact-red, final-exact-seven

### M17-A105 · PARTIAL original raw source/completeness no false pass
1. Raw original catalogue exact 4 refs, current positive receipt idempotent; incomplete retained stream marker overrides nominal complete native receipt; actual persisted large original and current corruption/restore; no false professional conclusion.
- 未证：Current selected tests supplement prior real retained/terminal accounting, not full result revisions/notifications/restart/UI/native; no new whole PASS.
- 证据：old-raw-exact-red, final-exact-seven

### M18-B080 · PARTIAL current raw underlying completeness repaired
1. Same retained stream flag raw M14EvidenceAuthority old incorrect pass/complete→current exact unknown/incomplete; full raw and scope/current original checks remain green, no professional gate bypass.
- 未证：No actual provider, OS/native permissions or full user View; prior DEV14 timeline and R32 separate evidence, no actual qualification/note/efficiency claim.
- 证据：old-raw-exact-red, final-exact-seven

## DEV13 broad 原始 6项失败逐条

| 原文件/用例全名 | 分类及后测 |
|---|---|
| src/main/core/bots/configuration-service.test.ts — M18 DEV-01a persistent Bot configuration B064: new migration preserves production-shaped 0043 project/Agent/Registry data and rolls back aborted migration receipt | stale exact fixture expectation, migration 0053 correctly appended；PASS exact title (independent A) |
| src/main/core/bots/memory-service.test.ts — DEV-05B private and shared memory (actual SQLite/content ownership, explicit synthetic runtime authority) actual 0050 SQL rejects contradictory scope states, replay preserves memory bytes and prior configuration | stale exact fixture expectation, migration 0053 correctly appended；PASS exact title (independent A) |
| src/main/core/bots/work-launch.test.ts — DEV-02 Work and original launch contract (actual SQLite/files; synthetic host proof where explicitly installed) 0046 additive/replay: existing config and M14 task history unchanged; actual SQL rejects contradictory receipt state | stale exact fixture expectation, migration 0053 correctly appended；PASS exact title (independent A) |
| src/main/core/applications/__tests__/mail-send-data.test.ts — original immutable mail package send through actual host and private SMTP migrates only the provable original prepare identity and leaves frozen sends unchanged on replay | stale exact fixture expectation, migration 0053 correctly appended；PASS 2 exact both titles in coordinator original run (coordinator allowed private loopback (independent sandbox exact attempt remains EPERM before body)) |
| src/main/core/applications/__tests__/mail-send-data.test.ts — original immutable mail package send through actual host and private SMTP upgrades v18 send records and retains metadata-only user-source provenance on migration replay | stale exact fixture expectation, migration 0053 correctly appended；PASS 2 exact both titles in coordinator original run (coordinator allowed private loopback (independent sandbox exact attempt remains EPERM before body)) |
| src/main/core/applications/plugins/__tests__/package.test.ts — external plugin install validation compiles shared refs and checks all declared ZenTao UI field paths | freeze-input omission / research regression fixture missing, not product assertion failure；PASS 1 exact selected (coordinator, observed exact raw evidence, not independent executor run) |

原 broad stdout e63b8ad326e1427e62feb27feb2d880fc7d4da84b07c2848249134b9a48fd00a / vitest JSON 5e5945f207b6c2f6c62da96264f7c16bbbc51b0687c4cab9f4916da5972c78b4；24个原skip全名见JSON。
协调者真实私有 loopback mail 2/2原判据通过，独立沙箱EPERM原红仍保留；M13 package 原 exact 研究输入9项均独立重新核对哈希且原冻缺，协调者原测试1/1通过。不是独立新增计数。

## 本轮独立 evidence / hashes
- old-raw-exact-red {'failed': 1} stdout 8b6507d0df36ccc4bb0b758034c67e0f69e639583dcc3d713d2b154988c6a522 vitest c390de7b5f8bc987adb45d7e4efa794a08aca3fe31438b13f11e2479de6d61d7 fixtures {'src/main/core/bots/plan-service.test.ts': '654f342273513d8cb37ba78c460517efc4619443985b1e955c057fba5f809e4f'}
- final-exact-seven {'passed': 7} stdout bbdd232131c9cd3d09dc87d3651db8b45b249e37179d47c46cdb249c7cb55ef1 vitest cdc522a56b470db06884715e15672dccae5448dd8919e8611e49f03f11e25669 fixtures {'src/main/core/bots/plan-service.test.ts': 'd753929341df1dabfe902b4281c9e50a7ecb93913df3888e1bc0324202961cee', 'src/main/core/agent/delegation-service.test.ts': '2ce926ce237cd66104725f1f6955c0b826329fdd5631d69a3699cdfa73e035ef'}
- a021-original-scope-regression {'passed': 1} stdout 69ad58859cc2a9bf4f4866e7c0e61ae97318a967c3d6c2aacbf4d3162a7e897e vitest e0fd601ff237b7ca27b1a811d9937d4536ce9292a8200a5b9f222a66667a7cab fixtures {'src/main/core/bots/plan-service.test.ts': 'd753929341df1dabfe902b4281c9e50a7ecb93913df3888e1bc0324202961cee'}
- raw exact both bodies SHA acd54a9bdaa5949ac923c8cd3fee51080d4d5cd0c989e8c062bb102d7edc8c08

## 资源
全部3个本人子runner wait/收集/独立短TMP清除，留原件和own xcrun cache证据。实际 Git动作只在临时测试仓库，公共git/源码/账/真实配置未动。
