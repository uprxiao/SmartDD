# I303 · A045 F4 独立软件终验的 A74 离线核对

原 A045 明确使用 F1/F4，要求实际 Git 集成、当前最终独立测试、原 M14 终态对账和同键交付，不限定运行语言。A044 等 F2 仍按原 D21 28 条和独立 oracle 执行。当前 A74 的 Node 路径可过计划和配方，真实独立集成输出仍有宿主质量门阻塞。本轮没有正式通过。

## 实际发现

1. 字面延期契约的 `final-integration-test` 只绑定真实缺失依赖后的最终独立验收。`plan-validation.ts:324–370` 禁止该 QA 用 `private-work-documents`。在冻结测试中将 QA 改为共享只读后，`defer-final` 诊断消失，但 `native-document-work.ts:148–161` 对软件独立验证又要求该 QA 使用真实私有只读范围。把 QA 挂到其他工作区且移除独立软件规则，也会碰到 `taskContract` 的非文档验证检查。原计划无需延期，且无需修改这些预期或给 QA 写权限。
2. 现有正式团队规则的 `actual-test` 能在同一 release 打开两个冻结的实际测试维度。必须有独立写出的覆盖用例、独立产品覆盖完成和同版实际读取，QA 领取集成版只读工作 `private-work-documents`。测试经冻结套件验证、真实签名资源指纹、确认稿配方 binder、独立用例 JSON 和当前 gate 对应同版 release。两条审批各有独立 id，两个冻结维度各包含 AC1、AC2。现有 `checkId` 按原尝试、审批和版本核，重复同审批只查原请求，不能当多一次实际独立运行。
3. 冻结 `BotQualityService.artifactGates` 对专属集成产生 `ordinary-bug-policy / BLOCKED`。测试把同 release 的独立测试精确置为受控 PASS 后，实际质量决策仍返回「当前变更事实缺证，不能推断为普通 Bug 豁免」。源 `quality-service.ts:552–565` 唯一兜底限具备原 native Git 记录且已独审的作者版。`git-integration-service.ts:133–147` 的正常专属集成基于 Host fast-forward 并明确拒带 operationRef 的独立 Git 候选；`m14-git-artifact-authority.ts:134–137` 因此不会给该 release 生成 nativeCommand。`src/main/index.ts:386` 的证据权威连接中，M14 原件、正文验证、软件测试和代码审阅都不会生成当前集成版可信 change-fact。即便软件双测各有真实 PASS，该版交付依然缺许可。这条生产缺口独立于 Docker。
4. 同键重复交付要在实际原请求还处原 L 同一回合、相同输入摘要时观察。`work-runtime.ts` 先核真实状态与当前交付事实，再用请求原键查重。终态后再新原生回合会改变来源或已终结状态。原失败、未知与待关通知使用 A045 原口径及 I294 独立读取全结果分片核对。

## 已备夹具

- `example-project` 为真实新建隔离 Git，小型计数器起始实现明确出错。唯一获准业务写入文件是 counter.mjs。作者与专属集成读取原 author-check.mjs，独立 QA 用原 qa-final.mjs。两脚本相互独立，正式候选必须仍保原固定字节。独立实际测试使用宿主批准的 bundled-node，准确当前 commit 与私有 scratch。
- `proof/plan.shape-only.json` 和 `proof/team-rules.shape-only.json` 仅为真实验证器的合成已知控制形状。新实际团队先按产品正式配置覆盖与最终两维，再用真实实例/规则 ID 确认配方，实际负责人自行形成原计划。模板中的合成 ID 不进入实际应用。
- `proof/confirmation-recipe.example.json` 和 `proof/independent-case-block.example.md` 是待真实原审批和独立角色采用的版本。A 实际 Git 候选、B 自动派发及原专业独审、I 专属集成、C 独立用例、P 覆盖、Q 独立执行两个维度，L 收原结果并安全终态交付。F1 的第二已核真实执行器、A045 提前实际请求及同键回执依旧是独立现场判据。
- `proof/local-node-oracle.json` 是普通本地 Node 的合成程序控制。实际原空实现两个场景 exit 1，临时隔离正控的作者和两条 QA 用例 exit 0 且都清场。临时复制已删除，原 Git 对象、字节和工件无变更。未经正式运行器的原生隔离，这些结果不算 App 的实际软件验收。

## 复验

```sh
cd /private/tmp/willyou-actual-final-f4.8ozcraqc
/usr/bin/env -i PATH=/usr/bin:/bin:/opt/homebrew/bin LANG=en_US.UTF-8 HOME="$PWD/home" TMPDIR="$PWD/tmp" XDG_CACHE_HOME="$PWD/cache" /opt/homebrew/bin/node node_modules/vitest/vitest.mjs run --config vitest.config.ts --maxWorkers=1 --no-file-parallelism --cache false
/usr/bin/env -i PATH=/usr/bin:/bin:/opt/homebrew/bin LANG=en_US.UTF-8 HOME="$PWD/home" TMPDIR="$PWD/tmp" /usr/bin/python3 verify-fixture.py
```

第一次 Vitest 因私有配置未加冻结 @root 资源别名而未收集测试，已保留当时报错和配置。当前六项定向复验全绿，包含真正的生产阻塞断言。本轮未启动 App、模型或 Docker，也未修改生产或公共用例账。
