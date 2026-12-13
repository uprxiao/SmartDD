# I360 A007 / A010 原业务和执行器复核

A007 和 A010 仍为部分通过。A007 优先，因为默认与显式选择可以顺序完成；A010 要三个真实回合在同一时间窗持续运行。

| 用例 | 已核原件 | 仍缺 |
| --- | --- | --- |
| A007 | DEV101 实际保存默认成员与多标签。B011 两同名实例均由实际 Codex `gpt-6.2-sol/high` 执行。UI147 默认 A 唯一交付。E148 保留同键 configuration-drift、零 WorkRun/Attempt/准入及原历史，再用实际 Codex `gpt-6.2-sol/high` 改选交付。 | 同一个真实冻结 Team 的默认 A 与显式 C，分别由已核 Codex 和已核另一执行器完成原业务。随后复核撤权与重选。 |
| A010 | IE120/IE138 三个原生回合重叠 38.967 秒，项目切换、W1 暂停、W3 无 Run 取消及 W2 原回合产生唯一版本已证。原配置全为 `claude-opus-5-5/high`，三路均走真实 Claude SDK，本机确定性夹具返回供应商响应。保留原正常关闭缺项。 | 在 W1/W2/P2 真正同时活跃的原控制窗口中，W1/W2 有已核 Codex 与另一真实合格执行器。原 I259 双执行器脚本继续保留在 `/private/tmp/willyou-mixed-focus.ya4dg8t8/run-a71-a010.mjs`。 |

DEV41 与 IES15 已证 Opus 在各自独立历史业务有真实执行能力。E55 的实际 HTTP 200/SSE 只核 offering 连通，零原生资格、零 Work、零持久凭据。以上历史 Opus 证据均未进入 A007 的同一原冻结团队，也没进入 A010 原重叠窗口。

## A76 A007 实包入口

本轮准备了正常产品接入，尚无当前同一 App 的第二种资格。协调者持有真实 owner 后在这一个独立 App 的正常设置配置已授权 Anthropic offering 和 Claude Code 智能体，目标 `claude-opus-5-5/high`。已有专用 Codex 订阅目标维持 A76 已核 `gpt-6.1-sol/high`。只有当前产品内两个实际 Profile 都可验证才继续。若当前独立 App 没有可用的已授权 Anthropic 绑定，缺项就是本人通过正常配置提供该绑定或现有已批准隔离 Profile 的授权入口。当前没有任何证据支持从旧测试配置续用该绑定。

```js
import {
  executeA76A007, ownerReadMethods,
} from '/private/tmp/willyou-role-focus-evidence.qpz66_w8/a76-a007-runner.mjs';

for (const method of ownerReadMethods) existingOwnerReadAllowlist.add(method);
await executeA76A007(verifiedCurrentOwner, {
  codex: currentExactCodexTarget,
  claude: currentExactClaudeTarget,
}, {confirmOnce:{codex:true,claude:true}});
```

- 每个 target 只含公开的 `{kind:'profile',profileId,model,effort}`。确认位只由原已授权动作设置。入口与 A76 深签名、固定 ASAR/main/原生、`owned-a007/userData`、同一实际 PID、出生身份和 WebContents 对照。两个当前目标都进入正常 Profile 状态前，不发行本轮任何资格，也不创建项目。
- `verifiedCurrentOwner` 沿用当前后台窗口的 guard/input/openProject/click/button/tab/select/obs/inspect/until/shot/dbRead/fill 接口及 `fixtureWrite`。适配沿用原 I258 和 I259。夹具写入仅限产品模板、团队、成员/规则和普通 T/O/Q 初始载体。两个项目登记、独立 P2 原 Work、所有主用例草稿、原计划、实际启动、撤权和重选由正常 UI 操作。独立 P2 Work 保持原草稿，普通 T/O/Q 不绑定 Bot。
- 同一真实冻结 Team 内，默认 A 走 Codex，显式及重选 C 走 Claude。B/D 独立读取对应原文。每条所需合法计划由真实负责人发出，同规划回合可能出现的中间拒稿保留直到原回合终态。自动复核由宿主按真实前置发出。只接受实际身份、原 Plan/Attempt/Task/Run/Turn、原作用域和唯一交付。实际二次预检被拒时保留原键和零派发；未知状态待原原因，不重发。
- 在实际 owner 正常退出后按 `closed-a007.mjs --closed <原退出回执 SHA256>` 核独立 immutable SQLite 和两处实际边界。原退出回执应在 `proof/normal-owner-exit.json`，包括交接 SHA、实际 owner PID/出生/目标、实际退出码 0、原监听关闭、无活跃 native、数据库身份和 SHA。没有实际回执时脚本拒绝。

## 离线确认

```sh
cd /private/tmp/willyou-role-focus-evidence.qpz66_w8
node offline.mjs
node check-a76-entry.mjs
python3 audit-inputs.py
```

实际完成 A76 包指纹/冻结文件校验、空内存 SQLite 的 56 迁移、10 条只读查询、19 个产品字段、两条动态 CDP 表达式、旧路径及错资格对照。对入口的七项缺/错目标以代理观察验证了零 owner 接触。真实 provider、业务库和 GUI 均未运行。本轮新增正式通过 0。
