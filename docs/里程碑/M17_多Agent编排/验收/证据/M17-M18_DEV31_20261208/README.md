# DEV31：生产 Profile 隔离、实际出站合同核对及真实 Opus 保续

2026-12-08，`feature/0.1.8` 原 HEAD `e62c1a7f1`，沿用 M17/M18 R1.0/T2.0/B0.12/A2.0。不使用日常 App、日常 Profile 或真实业务；用户已授权独立真实供应商专项。不是正式 Work 资格导入。

## 已实现与验证

- 受管 Profile 与普通 M14 运行分离：API 供应商使用宿主专用 root/HOME/TMP/XDG，选中凭据严格绑定，不继承其他 API Key、SSH Agent、全局 Git 或调试压缩阈值。普通 M14 不改。`observeManagedNativeLaunch` 保留精确 per-task 配置摘要，另提供只分离任务 cwd 的稳定 runtime fingerprint（不是权限）。
- Managed Claude 实际出站守卫在请求发送前核完整冻结角色正文、模型、effort、已登记宿主工具范围以及 current/input 入口，拒绝不符的实际请求；不以 role marker 或静态参数自报代替。回环与类型检查见 [driver guard](DEV31-guard-redgreen/tests.txt)、[Profile](DEV31-profile-tests/tests.txt)、[node/web](DEV31-typecheck/output.txt)。
- [最终定向 10 文件](DEV31-integrated-targeted/vitest.json) 182/182，无跳过；[可恢复源码](DEV31-source-manifest.json) 324 输入（覆盖 305、已批准资源 19），[覆盖档](DEV31-source-overlay.tar.gz)。

## 真实原生 Opus

[首次真实守卫实验红](DEV31-live-guard/output.txt) 不删除：合成作用门真实受理，但原 harness 对最后纯 JSON 文字的额外预期未满足；实际 5 个转发是独立受限实证，不追认整条通过。

[生产 Profile 实验原件](DEV31-live-production-profile/observation.json)、[测试驱动](DEV31-live-production-profile/managed-provider-live-production-profile.test.ts)、[结果](DEV31-live-production-profile/output.txt)：实际产品 `resolveProfileLaunch(governed:true)` 和 `materializeAgentPlan`、私有 Profile、原真实 Claude Code 2.1.334 二进制**无 wrapper**、目标 Opus 5.5/high、实际允许的 Model Hub 路由；原生 relay 核当次完整冻结角色与范围。无预设自动压缩阈值变更。四页普通合成库存每页 220158 字节；native 400000 window，前三原实际用量 118708、233023、348201；第 4 页实际 native auto `403373→56472`，之后同一原生任务回合读取 current 与 input 并提交准确 v2（delta -1）。在事件边界未经本轮读的作用门确实拒绝；此处不声称已存在的完整同轮读取被撤销（该情形另有宿主本地独立测试）。真实 manual `121467→1916` 后实际新合同及原会话恢复再次正确；原 native session 同一，四次合成合同 delta -2/-1/0/+1，12 条宿主实际 SQLite 已提交读/作用回执。原 provider relay 两代累积转发 21+4，七轮末原观测 HTTP200、无 guard reject；不把累计/末响应冒充逐请求独立账单。仅真实原生驱动+生产 Profile+合成私有宿主 gate，不是全产品业务权限、Skill 或项目硬 ACL。

## 构建、实际界面与交付边界

[最终打包与收尾证据](DEV31-postbuild.json) macOS arm64 asar `348a8b24b9c8673f416111caa882f21d27afeccaf2802a367bbc5df74d3d9346`，6 native smoke passed。[真实新装、重开、完整方法损坏、字节恢复](DEV31-final-fresh/result.json) 4 段真实 App 全部通过、原 PID 正常 0、无 renderer 错误。CDP 预检首条路径错误保留，修正到 `scripts/lib/check-cdp-expressions.mjs` 后通过；不重建原包。实际 App 这轮没有真实模型请求或生产 Work 准入。`DEV31-source-staging.json` 只暂存 11 个源路径、他方暂存不变，完整 324 源输入 index 摘要核对一致。

未新增正式整例通过数；187 条分母及层级不变，继续正式产品接线（DEV32 起）、真实群问答、Work 授权/方法/专业交接、其他实际供应商与人工层。

[白名单清单](manifest.json)：仅合成证据、脱敏观察、代码快照、截图和原件摘要；不归档凭据、私有 HOME、原会话数据库或真实业务资料。
