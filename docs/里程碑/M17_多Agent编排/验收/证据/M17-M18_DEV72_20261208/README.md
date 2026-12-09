# DEV72：M17-A066 实际预算预检独立事实修复（2026-12-08，仍部分）

原 [A066 U/I/E 四步骤、F8](../../测试用例.md)：明确请求硬金额时，只能在执行端约束/可信计量/在途已核全链保障才放行；对照真实可兑现次数，明确客户端估算不等于最终费用硬限。继续保留正式 F8 客户端估算实际配置缺项。

## 缺陷、修复与回归

旧正式 Host-only 预检若原负责人目录/实际 native 前置先失败，blockedProof 将同一错误复制到所有核验项，硬金额、客户端估算、未到限真实回合都显示缺负责人私有目录。新增 3 个真实生产 I/U 夹具断言（真实服务/SQLite、受控尚无原生启动证明），[旧三项红](test-red/vitest.json) 精确重现。

生产仅修改 native-document-work.ts：以授权的原 Work 账本独立核预算事实。硬金额缺实际执行端/在途证明明确阻塞；仅估算缺真实估算/在途余额明确阻塞且非硬费用保证；无金额请求且未到限的真实宿主管理回合账可单独 verified，并保留证据摘要。所有其它原生/Profile/权限/角色 Gate 仍阻塞，原日志/预检终态不变，不增加运行、尝试、实际派发或权限。原三项同断言 [绿](test-green/vitest.json)，Node/Web 类型均0；7 关联 test 文件 [369 green/1 skip/0 fail](regression/vitest.json)。

[349 精确源码](source/DEV72-source-manifest.json) 及 [overlay](source/DEV72-source-overlay.tar.gz) 工作区、暂存、冻结、构建四方 SHA 一致，只有本轮生产1文件、测试1文件改动。第一次独立包构建中完整厂商 LibreOffice 签名校验被 sandbox 拒失败，保留 [原失败](build-original-red/output.txt)；同一锁定文件完整 macOS 信任校验 exit0 后以同源/隔离 HOME/无账号环境重建，未经任何跳过签名，[构建 exit0、六 native smoke全通过](build/output.txt)。[最终包/ASAR真实主宿主哈希](build/packaged-hashes.json)；文件引擎/进程身份哈希与DEV67a相同；主宿主变动不继承旧实际供应商资格。

## 真实生产服务 I（合成前置受控 carrier，不冒真实供应商）

新独立 DEV67b 源相应生产服务 I 1/1，[原硬金额拒绝](actual-I/evidence/A066-I-hard-rejection.json)：可信本人将原 Work 改 USD1，真实 budget Gate blocked；受理同原 key 返回同 rejected/noRun/0新业务发行，与原两已结束准备任务/收据保留；0供应商。另 [独立有限4回合](actual-I/evidence/A066-I-finite-fulfilled.json)：原 prep、负责人、成员、原结果返回四回合实际生产 M14/Host 管理发行及结算、真实文档判据通过和唯一交付；原收据未改，计量/费用仍未知，不冒金额。 [独立闭库](actual-I/immutable.json) 15安全数0。旧源至DEV72只新独立预检诊断与测试，不改原真实预算权威。

## 真 App E 第一独立启动（保护停止，未执行 UI 业务）

首 E fixture 少一严格 read shape [驱动红](first-fixture-red/vitest.json) 保留；新独立 seed 真准备收据已结束，零原生资格/在途/供应商。实际 DEV72 App 启动身份正确，但原 65 表强保护在业务 UI 前即停止：两合成 profile seeded 均非默认，生产 AgentService.recordTools/normalizeDefault 按当前可用且首页显示的 legacy fallback 正常选择默认。原 App PID32301 正常 exit0、0输入、0业务步骤、0渲染错误。 [原实际失败](actual-E-first/actual-e1/result.json) 与 [截图](actual-E-first/actual-e1/actual-failure.png) 保留；[独立闭库全表](actual-E-first/actual-e1/closed-independent-startup.json) 只有 ai_profiles is_default 一位变化，把它还原在**只读观察内存**中能精确得到原哈希，其他64表、3可追加表及原业务行全同，15安全数0，完整性OK；并 [精确PID、两端口和物理数据holder](actual-E-first/actual-e1/physical-close.txt) 全空。旧独立根不重开、不重发。

新 E independent fixture 应用原正常本人默认设置/正常迁移前置，再以原同样65表严格检查跑真 UI；不得放宽快照或把旧失败记通过。本条仍部分，截至本证未执行真实 UI 预算保存和预检。D15 是研究验证过客户端估算不是硬限，但当前正式生产 M14ManagedTurnBudget 对实际金额/token/估算仍未知，原 F8 实际仅客户端估算配置及可信账本接线还缺，不可用研究或受控估算冒实证。
