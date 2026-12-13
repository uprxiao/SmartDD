# UI349 · 确认前准备的宿主接线复验

冻结 A76 + UI348 candidate-01，清单 SHA256 6e2a3a5f26604094338ea5182961beb5991126324645eb2f98834b7c4ab0ff47。14 个增量文件逐项与候选清单匹配。原候选源码及既有测试均保留，本轮只增加了私有测试、运行脚本和记录。

## 已实测通过的主路径

真正的宿主路由在本地 4/4 通过。目标从团队群下发时可准备需求或原型，由原普通 Task 转交时保留原 Task 并准备需求。另一项对照确认 configured offering 与当前执行器能力证明是各自必要的条件，缺一均无新 PM Task。

- 初始化按 main/index.ts:351–399 的服务关系组装，观察原发布工具白名单 agent-host-tools.ts:6–10 和 host-tools.ts:219–228 两个真实入口。生产 BotContextRuntime、NativeQualification 和 NativeDocumentWorkRuntime 在独立作用域投影 PM 的启动能力、全量工具以及固定的当前入口。真实 M14 准入、已发行原键、受控运行身份和 action effect 分开。
- 实际 L 从宿主读取本 Work 当前需求和准确参考附件，提交同一原键一次。产生独立 PM Task 及其确切 member/revision、实际 Task/Run/turn 和私有根，没有正式 WorkRun。相同请求原键仍只保留一个 PM Task。
- 实际 PM 从独立绑定读取交接、需求和附件全部原字节与 SHA，经过真实受控动作提交本人模板。需求和原型各在真实服务生成结构化原件。
- PM 原回合安全终止后，由生产 BotHostWorkRuntime 核原 M14 锚点并释放；L 只有一条原结果通知。L 的新实际回合在同一 Task 从固定入口全文读取当版准备稿。真实受限的 renderer RPC 路由返回原件摘要、版本和 Markdown。未确认状态、原项目文件/目录和零正式 WorkRun、零 Git 写副本持续成立。

真实外部工具模型、登录、进程鉴权和物理原生发行由隔离夹具提供其受控边界证据。没有启动 GUI、任何模型进程或监听。真实产品 E、原 F1/F9 和完整正式交付未执行。准备任务确实通过 AgentStore 在 M14 层创建原生任务与回合，准备收据在 Work 事件账，本轮未带来一条正式的 agent_delegations 行。

## 复现缺陷

1. **原需求修订后过版的 PM 待处理状态不会收口。** 用用户正常 reviseRequirement 把原稿改至新版本。历史交接和原件保留，旧 PM 原实际回合未发行。生产 NativeDocumentWorkRuntime.target 正确拒绝旧版本，但 BotAdmissionService 保留 admission=queued，原 M14 turn 仍是 accepted。该原准备键永远与新版不匹配。界面无法把它当成过版结束的历史。原位置 work-service.ts:289–309、native-document-work.ts:439–452、admission-service.ts:227–249。准备生命周期应在草稿版本切换时终结明确未发行的旧准备回合和准入，保留旧资料，并安全处置已经发行的原回合；不放开旧版权限。
2. **PM 实际失败后负责人看不到原终态。** 原 PM 被正式发行到受控 M14 后明确失败，生产 BotHostWorkRuntime 安全释放原准入。本 Work 保留准确失败回合且没有虚假材料，但 L 收到零通知，可信材料视图只提供 result:null。工作页只显示「尚无提交的建议稿」，没有原失败或阻塞理由。原位置 preparation-materials.ts:134–173 的通知仅在成功提交时创建；preparation-service.ts:38–47 丢失了实际回合终态；work-runtime.ts:430–438 无正式 Run 时只释放准入。需要关联原 M14 安全终态，于同一 Work 原键投影明确失败或阻塞并通知原 L，不以失败冒充完成，也不自动重发。
3. **原专业直接补问/接力仍缺。** 已授权准备成员当前处于 phase=preparation，只能读并提交自己的对应模板；宿主没有允许准备成员直接补问、把获准版本交给另一专业成员的动作。群回复仍统一路由到 L。PM 可以把待确认项写入建议稿并通知 L，这已经验证。B021 和 R25 要求的范围内专业直接接力仍需真实实现和验收。此项为路由审计，未刻意操作未经授权路径。

## 复验

    /bin/sh /private/tmp/willyou-draft-interface.oh5rj6u6/regress.sh mainflow-repeat mainflow
    /bin/sh /private/tmp/willyou-draft-interface.oh5rj6u6/regress.sh defects-repeat defect-red

标签每轮不同。两轮程序为同一冻结源码的单 worker Vitest，仅借用签名 A75 Electron 的 Node 运行时。前期受控适配的 continuity 枚举、通知队列查询字段、启动观察路径/版本及私有单调时钟输入数轮失败都保留。最终复验加入生产 BotHostWorkRuntime，正向仍通过，两项缺陷没有自动恢复。

M17-A002、M17-A084、M18-B021 本轮正式新增 0。
