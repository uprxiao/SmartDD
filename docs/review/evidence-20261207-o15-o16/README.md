# O15 与 O16 联合修复验收（2026-12-07）

- 分支 `feature/0.1.7-bugfix`，基线 `3e0a8121e`，含此前已暂存的 B24 Markdown 修复。实际候选 `release/mac-arm64/WillYou.app`，版本 0.1.7，macOS arm64。ASAR SHA256 `3c313d224e23709735cbe2c5ba8a6c5002a637c80e9ff21ee3e2e1e8f30ddba3`（验收前后相同）。未安装日常应用、未提交或推送。
- [选择器和提示红测](o15-before.log) 两个失败；[集合纳管红测](o16-before.log) 一个失败。修复后 [最终联合回归](related-regression.log) 21 个测试文件通过，775 个子测试通过、1 个跳过。[两项受迁移影响的邮件合成场景](migration-mail-regression.log) 另通过 2 个指定测试，未执行的其他邮件用例不计通过。类型检查通过。[原生打包自检](native-smoke.json) SQLite、PTY、语音、文件、Office、文件监听通过。
- 打包初次在默认沙箱内失败于 LibreOffice 原始签名核验；在允许环境对同一资源的官方签名复核返回 0，不更改资源锁或签名检查。最终 `pnpm package` 成功。中途旧迁移清单断言红测已补 0043，重放保留旧绑定；同一时点的 native rebuild 和测试争用导致前次加载失败，后续串行复验通过。

## O15 配置设置与实际接收

- [隔离真实 App 结果](o15-app/result.json)：4 个场景全部通过。使用合成 Codex 登录配置和本机协议搬运夹具；实际执行打包 renderer/main/数据库。在无 run 时选择 Ultra，正确展示待生效和唯一切换记录；普通新回合的 `turn/start` 接收 ultra；暂停 Goal 的 `thread/settings/update` 在恢复之前；活动 Goal 不新建/中断目标并按顺序更新后续回合配置。实际正常退出 code 0、无 renderer 异常，SQLite 保留选择和接收 revision。
- [设置待生效](o15-app/A-pending.png)、[普通回合确认](o15-app/B-ordinary-ack.png)、[暂停目标恢复](o15-app/C-goal-resumed.png)、[活动目标](o15-app/D-active-goal.png)、[合成原生 RPC 记录](o15-app/native.jsonl)。
- [实际 Codex 0.173.0 无模型请求探针](native-goal-probe.json)：独立 HOME/CODEX_HOME、只读线程、无凭据，更新后收到模型 GPT-6.2-Sol 与 Ultra 的设置通知，原暂停 Goal 对象一致，`turn/started` 数为 0。此探针不实际调用模型或证明服务端内部计算量。

## O16 技能集合

- [隔离真实 App 结果](o16-app/result.json)：两套合成安装包各两个技能（一对一致、一对不同），搜索显示一个集合，选择 Claude/Codex 自己的来源，Antigravity 默认不纳管。点击确认后只绑定四条成员，无关技能保持未纳管；正常退出再启动保留映射。13 个原始夹具文件 SHA256 未变，两次测试实例正常退出，无 renderer 异常。测试不安装或变更用户日常 pstack。
- [集合发现](o16-app/01-discovered.png)、[目标选源](o16-app/02-source-selection.png)、[纳管结果](o16-app/03-managed.png)、[无关技能保持原状](o16-app/04-unrelated.png)、[重启后集合](o16-app/05-reopened.png)、[重启后的目标来源](o16-app/06-persisted-targets.png)。
- 单元/集成层额外覆盖独立项目作用域、原生来源复用、跨目标受控投影、相对引用、目标原件冲突、集合成员缺失撤销本方已有链接、新成员不自动扩张、迁移重放。独立非集合的同名冲突仍维持现有阻止/提示，不将本次通过扩大为任意插件/任意执行器兼容。其他执行器实际技能调用尚未做真实模型验收。

## 驱动失败保留

首次默认沙箱的 loopback EPERM 阻止测试进程启动；随后同时启动两套隔离 App 与联合回归时导航 readiness 超时。独立串行重试成功。O16 首次串行操作已通过确认纳管但 CDP Cmd+A 未正确选择搜索框，修正为真实 CDP 编辑命令再复验。未改变产品代码或候选 ASAR。失败记录见 [O15 启动](initial-driver-failures/o15-startup-timeout.json)、[O16 启动](initial-driver-failures/o16-startup-timeout.json)、[O16 输入驱动](initial-driver-failures/o16-input-driver.json)。最终为上述实测范围通过，不追认失败尝试为通过。
