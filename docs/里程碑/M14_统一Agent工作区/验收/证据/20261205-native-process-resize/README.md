# B14 子 Agent 过程抽屉宽度调整（2026-12-05）

## 根因与改动

任务内原生子 Agent 的「查看过程」使用独立的 `.agent-task-aux`，原宽度由 `min(336px, 46%)` 固定，且未提供鼠标分隔条；外层文件面板的分隔条不能调整这个内层抽屉。为抽屉增加独立的可访问分隔条及指针捕获、方向键和宽度限位，保留原默认宽度与当前任务内的调整偏好。在窄窗口或并存文件面板时临时限制宽度，空间恢复后还原，不改变外部文件区域的偏好。

## 实测

- 旧包红测：U 打开原生过程后找不到调整宽度的分隔条；真实隔离 App 中 Claude SDK 任务的右边界向左拖动 160px，详情仍为 336px、会话仍为 808px。[单测红测](red-tests.txt)、[旧包结果](red-result.json)、[旧图](old-fixed.png)。
- 相关 3 文件 137/137 测试通过、node/web 类型检查 exit 0。[测试](green-tests.txt)、[类型](typecheck.txt)、[测试准备](test-prepare.json)。
- macOS arm64 新包组件自检通过；真实隔离 App，Claude SDK 选择及合成持久历史通过产品正常入口加载；私有 CLI 夹具仅输出版本、拒绝其他调用。没有真实模型或子 Agent 运行。通过真实 CDP 鼠标拖动、关闭重开、切换第二个子 Agent、独立文件面板、深色窄窗口与恢复验证 19/19 断言。初始 336px 向左拖 160px 得到 496px，向右拖 100px 得到 396px；两端 240/904px，保留主区。当前任务内重开及切换保留 460px；文件面板偏好不变，临时窄窗恢复到 710px。六轮拖动各观察到 12 次持有指针捕获的移动及正常释放。无 renderer errors、无模型 POST，两次正常退出 code 0。[结果](result.json)、[驱动](driver.snapshot.mjs)、[预检](driver-preflight.txt)、[包哈希](package.sha256)、[组件自检](package-smoke.json)。
- 首次新包自动化无逐帧节奏的拖动中，第一轮只增加 13.33px，未达预期；后续反向、限位及恢复断言通过。保留失败结果；增加只读指针捕获事件轨迹及 24ms 每步真实拖动节奏，未修改生产代码或包，同一哈希复验通过。首次没有事件轨迹，不推定其具体丢失原因。[首次结果](fast-drag-failure.json)、[首次驱动](fast-drag-driver.snapshot.mjs)。
- [初始](before-drag.png)、[拉宽](wider.png)、[拉窄](narrower.png)、[深色窄窗](dark-narrow.png)。

本包同时保留 B12/B13 两项待安装修复。仅关闭隔离测试 App，未替换日常 App。
