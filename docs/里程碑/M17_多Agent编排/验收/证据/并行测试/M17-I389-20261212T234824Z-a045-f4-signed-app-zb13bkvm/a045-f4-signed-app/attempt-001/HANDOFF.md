# I389 · A77 A045 软件 F4 实包入口

已把 I324 的正式小 Node 场景迁到唯一新根。保持原合成项目、配方、软件测试实际审批和技术／业务独审。签名包预检和时序红绿已通过。现有证据属离线测试与准备，A045 仍为部分通过。未连接实包调试、账号、模型或外部服务。

## 协调者执行

在本轮唯一 UI 时段使用以下固定入口。包路径和包哈希写死；每次正式业务使用新项目标签和本轮创建的空 `userData`。

```sh
cd /private/tmp/willyou-a045-f4-signed-app.zb13bkvm
/usr/bin/env -i PATH=/opt/homebrew/bin:/usr/bin:/bin LANG=en_US.UTF-8 /opt/homebrew/bin/node owner-a77.mjs --verify-package c611b6ce5029c91b440e54992f8a2154e08120c5cd20deaab340e1f883c5e33d
/usr/bin/python3 -I -B prepare-project.py i389-live-first
```

从 `live-request.example.json` 在此根新建 0600 的 `live-request.json`，只填测试项目标签、已经批准的真实 Claude Profile 显示名（`I389 ` 开头）、它有资格的准确模型和档位。保留准确 A77 manifest 和预先已授权的隔离 Codex CLI 入口。描述符不包含凭据或附加环境。实际 Profile 不可用时使用正常产品供应商配置。保持原 F1 另一执行器，独立 B 审核须实际走 Claude SDK，由 Codex 担任具当前文件资格的作者。第二实际资格成立前，本轮不创建正式项目或 Work。

```sh
/usr/bin/env -i PATH=/opt/homebrew/bin:/usr/bin:/bin LANG=en_US.UTF-8 /opt/homebrew/bin/node owner-a77.mjs --live /private/tmp/willyou-a045-f4-signed-app.zb13bkvm/live-request.json
```

按原签名主进程和本轮启动身份核对证据。若真实流程结束，先保存原 App 正常退出、双监听关闭，再用独立闭库入口执行。原路径和 SHA 由协调者从本次关闭回执取得。

```sh
/usr/bin/env -i PATH=/opt/homebrew/bin:/usr/bin:/bin LANG=en_US.UTF-8 /opt/homebrew/bin/node verify-closed.mjs '<本轮绝对路径>/proof/owned-app-result.json' '<此文件的 SHA-256>'
```

未知或失败保留原键、回执和新 `runtime` 内分步原件。重新执行需用另一合成标签和新的独立工作根，不能复用已发键或修改原闭库。同一 SDK、同一个模型显示名称、旧 Host reader 均不补实际 F1。原 I324 的其他 F1 工位与旁路对照，以及 A045 的独立异常 UNKNOWN 仍按原合同补证。新软件执行专用于正式正向和原真实提前拒绝、同键及通知终态，不能据此补 A043/A044 的 D21/F2 28AC。

## 本轮离线已核

- 校验原 I324 的 24 个静态文件与四份合成文件原 SHA。只迁移签名和输出身份，以及精确收据关联。A77 签名实际用 `/usr/bin/codesign --verify --deep --strict` 复验，实际编译主进程、import audit、签名 ASAR header、renderer 实际 JS/CSS 及整个 manifest renderer 清单均按实际 ASAR 重核。六项原生检查读取 A77 原制品的已验结果。
- 精确复现旧问题。三个实际设定的 `before-effect` 模拟同一 L Task/Run/Turn 先拒绝、后两次同键成功。旧断言报 `3 ≠ 2`。新按顶层原工具 item 的实际 `item.created/updated` 事件序及同源身份分别匹配各自唯一读取回执。提前拒绝以对应回执时间确认在作者终态之后且审核前。两次同键成功仍需同摘要、同 intent/receipt、同原 M14 绑定/代数/原生会话与回合，各拥有独立读取周期。11 个反例包括歧义/错回合/错键/同键不同摘要或回执/重用读取周期。结果见 `offline-effect-window.json`。用例输入为合成，不当作产品运行。
- A77 的 56 迁移和 12 条实际观察 SQL 用真实内存 SQLite 准备，并用额外独立合成临时库实际复核 `mode=ro&immutable=1`、字节不变和无边车。复用私有真实 Git 夹具的 staged/unstaged/untracked 三对照。旧 A74/A75 包、旧 I324 路径、软链和越界、错误摘要及资格缺失均被拒。两维及缺独立前置、额外写权限及不全分片均被原夹具拒。
- 实际启动仍需协调者持唯一 UI 和已获准的两份当前实际 Profile。早期若自然未捕获到原 B 待审的窗口，或工具/回执无法唯一关联，保留缺项。成功真实 Gate 须等原父和原生收尾、真实软件最后两次 QA、准确 SHA 和实际可追溯原 M14 relation/attempt/notice；先记录 `queued_for_parent` 实物，再核闭库唯一最终交付。S 的异常投影保持独立，不插入正向持久化状态。
