# DEV55a：M17-A066 当前真 App 预算入口局部验证／原驱动失败（2026-12-08）

原 [A2.0 M17-A066](../../测试用例.md) F8 U/I/E。已有 [DEV09 正式 U/I](../M17-M18_DEV09_20261208/DEV09-A-formal/formal-dev09-a-results.json) 独立硬额无实际可强制证据时不发行、合法宿主次数规则有限预留／释放。当前 DEV49 不重建，两个真实合成 confirmed/validated 独立 Work 前置，无供应商或实际角色能力；[独立前置原件](fixture/fixture-execution.json)。

- 1个真 App，初始核验通过，真实进入项目、群、指定 A Work、四板块并点击「工作信息」。原真实 [失败现场](actual/failure-2.png) 确切预算卡已展开，并显示「已发行 0 · 已预留 0 · 上限 未设置」「实际计量未知不记零」「硬金额上限没有真实可强制证明时会受阻」。但实际 `Input.dispatchMouseEvent timed out`，驱动当场停，原鼠标动作最终子回执未核，不尝试依赖后续，不判该按钮业务缺陷。尚未点击「调整预算」、输入/保存或发预检。[原 App/driver 结果](actual/result.json) exit1，App PID47004 正常退出0；[独立 immutable 后验](actual/independent-readonly-failure-close.json) 确认0 budget policy revision/operation、0 prep/Run/attempt/active/native/secret/provider及准确两个监听已释放。不回放原UI，不重复尝试未验定的场景。驱动计划仅为未执行后续依据。
- 原 F8 要求有实际客户端估算配置和可兑现次数对照；当前生产 `M14ManagedTurnBudget.quote/usage` 只核管理回合，金额、估算/币种和 token 均保持未知，`NativeDocumentWorkRuntime` 拒任何当前无可信证的金额硬限/估算，不能以供应商 HTTP 次数冒已知收费。现有真实正式 DEV33a/37/41/48 未证实际 estimate-only 报价流到本产品。D15 的真实 CLI budget 客户端估算是前期实验，不追认正式。现行实际 native qualification 前置不满足时可能给泛阻断诊断；本次不曾执行比较预检，不将源码推演写成实际业务结果。

**本条仍部分，不新增正式通过。** 已证真实预算入口与谨慎说明，但尚缺真实 App 硬额/可兑现次数实际预检比较、正式实际仅客户端估算配置。支持实际硬金额正向并非本条必需，原合同不追加。不为提高通过率重跑无完整前置或扩大权限。正式唯一账保留本轮红与下一缺项。[清单](manifest.json)，无私有 DB/HOME 或真实供应商数据。
