# M17-T14 R11 同模型独立返工专项：实际失败、宿主受控接收与新版本评审

依据冻结 R0.4/T0.14/A0.13/R10 摘要（四项 SHA 通过）；生产 HEAD `0fb65a2cd972a753c5fe87bb8611605684d72bf7` 未改。不同于先前 unresolved Claude threshold1000 诊断，**本轮新建合成 cents rebate 阈值 2000**、独立私有 Git 项目/工作树、无用户日常业务和文件。按用户明确授权实际配置模型研究、root 协调指令，共 **3 个不同真实模型提示，三个 terminal receipt completed；无模型重试／其他 Agent**。不把此研究计为正式验收。复用已证实际配置 native Codex gpt-6.1-sol/相同 gateway route（0.171.0，实际二进制 SHA），从已继承授权的 RJMODEL_API_KEY 内存注入私有 child，不读凭据文件、不保存实际 key。

## 1. 独立工作区与冻结证据

- 实际 Git base `d1e988a974232fcf84df83be0396b55b4d78be18`，新 worker worktree 源自此 commit；main 有实际 staged.txt 已暂存、dirty.txt 未暂存、untracked.txt 未追踪的合成变化。主分支 HEAD、branch、git status -z、indexStage、staged/unstaged diff SHA 及 main 工作文件 SHA 在全部关键步骤逐项一致，不合并主分支。
- Host 冻结 spec.md、test_rebate.py 在 worker 可写目录之外；同一 SHA 始终有效（frozen-test-spec SHA）。纯函数合成规格：总金额整数 cents，2000 inclusive 起 floor(total/10)，低于为零；无副作用。实际红测试 8 条共 7 个通过，唯一失败 input=2000 (actual0 vs expected200)；后续测试在 host read-only OS sandbox 执行，未采用模型写的测试。
- 实际模型 catalogue 再确认 native alias 支持 low 与 max。old/new reviewer=max，同一 alias 的 worker=low。排除含自动 task delegation 的 ultra，不跨模型比较等级。各次使用 independent private HOME/CODEX_HOME 和 actual native process/thread；readOnly/never/no-network-tool reviewers，无任何客户端动作获批或实际工具项。
- Worker 原生 thread.start 的真实 sandbox metadata 为 workspaceWrite/never/networkAccess=false；turn/start 明确提交 worker exact writableRoots、排除隐式 tmp、新网络访问 false。外层 OS sandbox 限写每个自己的私有 HOME、worker 才允许精确私有 worktree，deny 其他 file-write（/dev/null 例外），禁止用户 home file-data 读取（只读实际安装 vendor 例外）。实际受控私有 scratch 验证允许自己 HOME/worker、拒绝 protected private main/host-frozen，未访问日常数据。不声称该原语证明所有外部系统隔离。模型 provider 传输依旧为用户批准的配置路由，而非 OS deny network。

## 2. Attempt-001 原生直接 write 的实际失败（保留原红）

| 角色 | 真实提交、回报、结果 |
|---|---|
| old reviewer | 独立新 max session，以 exact base commit + frozen spec + 源文本作为输入，未把红测试结果给模型。实际 return structured FAIL，完整 echo base commit，boundary_2000=0，说明严格 >2000 排除了 inclusive 边界（正确独立负评）。无工具项；6941 ms。 |
| worker | actual independent low session，只允许 rebate.py 本地编辑，实际 native fileChange 尝试正确的一行修复（> 改 >=），该工具收据明确 **status=failed**，native stderr 记录 Failed to write file，模型也明确回复编辑被 blocked、文件不变。虽然原生 turn terminal completed、有 usage，**实际工作区 source hash 相同、git status 为空，没有文件写入效果**。14085 ms。主分支 snapshot 仍一致。 |

Host scope guard 拒绝执行测试、提交或新评审；原 attempt-001 result=observed_not_passed。未把 turn completed 或模型说出正确 patch 当业务作用完成，没有重发 worker。之后仅做实际无害私有 scratch 的诊断：同 exact outer policy 允许 worker scratch，拒绝 protected main；标准两层保护 sandbox 的 smoke 在同私有 scratch 发生 sandbox_apply: Operation not permitted。由此仅说明额外嵌套保护存在实际兼容性障碍，与此工具失败相符，**非相同 Codex 内部生成 profile 的精确根因证明**。不为得到绿而解除保护、扩大访问或声称 native 编辑成功。

## 3. Attempt-002 独立且明确的 Host-mediated 产物接收（非直接 Worker 编辑通过）

Root 协调者明确批准安全备选方案：原 failed direct fileChange 有确定终态及未产生效果，使用同一实际 Worker 产出的确切一行 diff 作为候选 artifact，**host 验证并接收**，而非再发模型/重新授权 native tool。验证原始实际收据 item ID、状态 failed、exact authorized file path、一个 update/hunk、无 move、base commit/source SHA 与尚未修改现场一致，补 Git patch 头（hunk 字节不改变）。真实 git apply --check 成功，随后 host git apply 到 private worker tree；actual contents 正好是已收到的 diff 文本要求。scope gate 只改变 rebate.py、main 未变；执行模型源前用严格 pure AST whitelist（无 imports/calls/loops/attributes/side effects），再运行完全同一 frozen tests **8/8**。

实际 host 提交 repair 为 `63a21302bb7957b96850fb0c2f509f41961c1290`，复核 commit object 源 bytes 与测试版本 SHA 一致，干净 worker tree 上同 frozen tests 再跑 8/8。旧真人式独立模型 review (FAIL) 绑定旧 commit，与新 commit 不符，host 规则明确 oldReviewEligible=false，保留真实旧收据，未改写 verdict／版本。

第三个也是最后一个实际 prompt 是独立 fresh max reviewer，仅给新 exact commit、同 frozen spec、实际新源文本，不给旧 review/commit/answer。实际 independent native session 回答 structured PASS，精确 echo 新 commit，boundary_2000=200，并独立解释 >=2000 时 floor(total/10)、以下 0、无副作用；无工具项；11771 ms。host 新版本 gate 证据：newReviewEligible=true、three distinct actual native thread IDs、oldReviewEligible=false、same frozen tests/spec、main exact preserved、hostMediatedExactWorkerDiff=true、directNativeWorkerEditPassed=false。最终 **observed_host_mediated_passed；不是 actual native worker file write success**，亦非正式 M17 工作流已实现。

## 4. 原生档位、计量、真实 reviewer 与范围

三个实际 native thread 与 turn ID 独立、同 configured/report model alias gpt-6.1-sol。提交 turn/start、原生 open 回报、私有真实 rollout turn_context 全部一致 max/low/max；不把客户端／native 回报当 provider independent effective grade 或实际物理模型身份。实际 native last token receipts：

| 实际回合 | terminal | total/input/output/reasoning tokens | elapsed ms |
|---|---|---|---|
| old reviewer max | completed expected FAIL | 11302/11090/212/138 | 6941 |
| worker low | completed, file effect definitively failed | 11681/11637/44/0 | 14085 |
| fresh reviewer max | completed expected PASS | 11437/11089/348/260 | 11771 |

sum per-turn last native receipt 34420 total、33816 input、604 output、398 reasoning output、11505 cachedInput、22302 cacheWriteInput。严禁按 tokens 估算确定实际账单或硬成本，strict provider identity 仍未证实，真实模型 response 质量/能力也不能从数值普遍推断。

## 5. 复核与清理

精确 host Git 命令、红绿 JSON、真实 synthetic two-commit bundle、frozen source/test/spec、raw sanitized native RPC/usage/time/作用收据分档留存；独立 offline bundle clone 对 exact original commits 重跑同一 red/green，结果一致，**不再消费模型**。首次离线证据输出的 shell colon 变量格式错误保留；只修正证据提取 path，未改模型输入/真实测试预期。root path 已冻结，两个 actual model 脚本及作用证据保留，不提供自动 live 重跑，任何新实际模型执行须当前明确授权。

所有四个实际 native process root（一次 catalogue、三次角色）均 actual exit=0 / 精确出生身份及 native owned group stopped，独立批量观察全部 stopped。删除本轮原始私有 runtime/HOME/CODEX_HOME/Git/rollout/本地 helper 副本；仅留 synthetic bundle 和证据 hash，不保存真实继承密钥/日常数据。原生产/日常 App 未碰。正式 M17通过0；该复杂证据说明分离 native turn、业务效果、host 接收 artifact 和版本 gate 的必要性，不推翻独立 E07 真直接写入证据，不把本次 native edit failure 隐匿。
