# DEV74：M17-A066 新独立真实 App 预算 UI 与准确拒绝（2026-12-08）

继续 [DEV72 原红/绿、真实 I、第一真 App 保护停止](../M17-M18_DEV72_20261208/README.md)；不重开上一物理根/旧业务键、不修改任何生产文件或已证包，不改变原 A066 判据。本轮补齐原 UI 硬额、可兑现次数独立预检。

- 新独立 fixture 使用真正既有 AiProfileService 用户默认设置后再正常迁移；[原默认配置证据](evidence/default-initialization.json) 从无默认到合法合成 legacy 默认并迁移保持，未假设已安装工具、真实 login、提供商或 Profile 资格。 [真实源/包前置](immutable.json) 349 输入/2独立合法确认稿和有效计划，各自原准备实际 M14 终态、各1个宿主管理回合、已排空，零外部凭据/实际供方/真实资格。DEV72 与前置一模一样，[包绑定](package-input.json)、Node/4 literal CDP/7 dynamic/plan 全通过；65 表原严格保护一项未删，以独立当前真 App 测试。
- 实际1：从界面打开 A 的原计划及预算卡，真实输入并保存唯一 USD1 硬额和本人原因。原已发行1/预留0，原实际金额未知；[保存前实际 UI](actual-e1/A-budget-edit-exact-before-one-save.png)、[实际保存后](actual-e1/A-saved-budget-current-unknown-facts.png)。
- 实际2：一次原预检，真实 budget blocked：“当前实际执行端没有可核强制硬金额上限及在途金额证明；不能以客户端估算或次数保证最终费用封顶”。同原计划、原回执 rejected/preflight-blocked、noRun、无确认启动按钮，原资格门仍拒，真实调用0。[实际 UI](actual-e1/A-actual-budget-preflight-specific-terminal-rejection.png)。
- 实际3、4：独立 B 同原 Work 保存有限宿主回合2（前已发行1/预留0），原唯一 budget 核验 verified＋对应原策略/used/reserved/unknown证据摘要；其它原生/权限/角色门仍真实 blocked；总体预检 rejected/noRun。 [实际保存](actual-e1/B-saved-budget-current-unknown-facts.png)、[实际预检](actual-e1/B-actual-budget-preflight-specific-terminal-rejection.png)。这不等于 B 获得真实执行器资格或金额保证；有限次数实际派发正向在 DEV72 独立 I 已核四回合/实际原文档交付。
- 实际5：两原业务回执及原2准备预算收据不变，唯一新增2预算策略、2终结启动回执及6合法对应本人/宿主事件。65原表逐SHA不变，15安全计数为0，DB quick/integrity/FK、同原物理 DB、无WAL/SHM。所有5个观察均通过，原 App PID38462 正常exit0、无渲染错误，精确两端口及物理data holder全空。 [原实际步骤/截图/收据](actual-e1/result.json)；[独立闭库](actual-e1/independent-postclose.json)；[物理退出证](actual-e1/physical-close.txt)。

**结论：** 原 A066 的当前本机硬额精确拒绝、次数/实际预检/说明 UI 及受控生产 I 已闭合，其它资格门不缩减。仍不能把整条记为通过：F8 “一实际只报客户端估算的配置” 尚没有正式实际 SDK/driver 估算原收据的产品接线。D15/当前未知金额/受控夹具都不冒正式计量。真实费用硬限在有全链证明时另验。
