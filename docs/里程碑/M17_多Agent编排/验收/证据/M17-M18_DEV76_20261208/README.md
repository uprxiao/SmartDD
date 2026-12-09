# DEV76：M17 A065/A066 原用量计量与预算可证明边界（2026-12-08 / 12-09）

本批只处理已授权的本地合成测试数据及独立打包 App，未实际调用供应商、未使用日常 App、未声称真实模型或实际费用。A065/A066 均为部分，整条通过数不增加。

- 修复：SDK 客户端逐原回合累积估算按确切原结果和前序差额计量，原 receipt/identity 稳定；丢缺、不能证明价格、冲突与重复分开，仍不承诺真实账单/硬金额。Work 与原 Attempt 显示原计量来源、已知／未知/冲突，宿主管理次数独立且原共同回合不重复计。生产源 352 路径冻结，[源码/构建](source/DEV76-source-manifest.json)；初始原红 2 项，过程型别红留存，最终 Node/Web 类型检查 0、定向 17 通过、关联 453 通过 1 跳过、真实包原生 smoke 6。 [最终测试](regression/regression.json) · [真实构建 SHA](build/packaged-hashes.json)。
- 真实本地 Host/M14/SQLite 受控 SDK 数字原回执，两原 Attempt、6 管理回合；当前已知客户端估算 USD 0.001／1，未知 5；已知 tokens 120／1，未知 5；实际收费未知 6。另一 Attempt 的旧原 receipt 80 tokens/USD 0.002 原样留存、冲突当前未知；不是以估算代费用。原预算硬控不可证明，不承诺硬限。[原受控证据](actual-final/evidence/A065-E-precondition.json)。
- 第一次实际 E 为红：独立 App 启动合法本机工具检测／通知设置默认变动，观察器此前置守卫停在 UI 前，0 输入；独立核对 68 业务表、20 安全计数、两原物理成果、时钟不变，PID59411 正常退出、两端口及数据库持有者清。[诊断](actual-first-red/coordinator/closed-first-startup-diagnosis.json)。未在旧根重开。
- 新根修复夹具核对：仅允许确切本机工具检测元信息以及一个既有通知默认项，无业务改变。5/5 真实 App E：原 Work/预算、已知 Attempt 和冲突 Attempt、原前后回执读取；12 次受控只读导航，0 业务变更、0 真实供应商，PID68942 正常退出，0 Error／68 表原样／20 安全计数为零／2 原物理产物保持，两个隔离端口与数据库持有者无，SQLite sidecar 无。[真实页面](actual-final/actual-e1/a065-usage-ui-result.json) · [独立闭库](actual-final/coordinator/independent-closed.json) · [物理释放](actual-final/coordinator/physical-after.txt)。

原 A065/A066 还需原 F8 已批准真实来源的可用实际计量或明确未知、实际模型/Profile 边界。受控 SDK 仅验证生产计量合同，不能冒充真实供应商。A066 原硬限真实阻塞与合法有限宿主回合沿用 DEV74/DEV72 证据，仍需完整原 F8。
