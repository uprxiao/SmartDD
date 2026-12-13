# M17-UI390 · M18-B021 专业通知终态

IE385 归档原 Work 在 seq 42、43、68 保存实际 question、answer 和 handoff，seq 69 的负责人汇总修订把三条原通知都改为 `BOT_PREPARATION_CLOSED_BEFORE_ISSUE`。各自没有原发时间、原生回合或 Run。实际两个专业材料已保存。归档摘要 SHA-256 为 `734fc9080e0a57c14a8239decd26e45b511dfe87a8f0bf45bb58646a1e3e339c`。

A77 的 `preparation-materials.ts` 先检查是否存在回答行，再直接汇总当前材料和写入 revision。由写入触发的 `retire` 会取消未发行的原通知。受控集成用正式准备服务、实际私有 SQLite 和 AgentStore 重演；三项原通知身份及受理释放由产品准入接口产生。外部执行器和原生过程身份是独立夹具。

| 状态 | A77 实际结果 |
| --- | --- |
| 全部三条只写入未发行 | 写入汇总稿，三条原通知全部被取消，与 IE385 归档一致 |
| 单独 answer 未发行 | 另外两条已真实完成并释放，仍写汇总稿且取消原 answer |
| 真实完成但原资格仍认领 | 仍写汇总稿 |
| 真实终态为 unknown | 仍写汇总稿 |
| 先前测试中的原问题交接正在运行 | 已经有 answer 记录即写入汇总稿 |
| 三条原回合均完成且释放，负责人的镜像通知正处于其真实原受理回合 | 同一负责人可以保存新稿，没有等待其自身当前回合结束 |
| 用户主动修订未确认稿 | 允许结束未发行旧通知，保留原材料历史；新需求稿可以正常继续 |

最后重放 A77 得到 **15 通过、5 条预期业务失败**，见 `vitest-final.json` 与 `vitest-final.txt`。早期平台错误也保存在 `vitest-baseline.*`，由此机沙盒拒绝 `uv_uptime` 引起；后续测试经正式的可注入单调时钟规避，未改生产实现。没有访问 IE385 原数据或任何在途库。

协调者可将 `b021-peer-terminal.test.patch` 应用到候选独立冻结源，并用锁定 A76 Electron Node 单 worker 执行整份 `src/main/core/bots/specialist-preparation.test.ts`。本组的生产源始终冻结，不领取真实 App 或供应商验收。
