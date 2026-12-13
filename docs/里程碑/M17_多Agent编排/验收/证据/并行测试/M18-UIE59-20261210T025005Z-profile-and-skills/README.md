# M18-B006 实包模型与 Skills 配置验收

A2.0 B006 的 U/I/E 通过。本轮与 M17-A076 共用实际模型配置前置。基线为 feature/0.1.8 的 8acea80a7f27a85499dd20c9b18f88c815c0c067，复用 [UIES56 已核 macOS arm64 隔离包](../M17-UIES56-20261210T022350Z-sealed-software-environment/README.md)。

| 原步骤 | 当前实际 |
| --- | --- |
| 搜索纳管方法及选择实际 Profile、模型、档位 | 真实全局 Skills 查到已验 grilling 和 how，两个包均有摘要且未开自动授权。在真实编辑器选择 E55 已连通的本机 Profile，通过当前可用目录选择 claude-opus-5-5 和 high。 |
| 挂载两个方法，移除一项、保存重开 | V1 保存两包，V2 移除 how 后发起正常冷启。重开仍准确选中原 Profile、模型、档位和 grilling，全局 how 可查且为未选择。V1 按实际 ID 独立只读回查并与原内容一致。 |
| 不可用项和预检原因 | 真实编辑为未登记目标，配置提示保留输入，实际主进程状态返回“原 Profile 未登记目标模型……不自动使用默认模型”，真实 App 显示同一句。V3 保存原不可用值，保留 V2 原方法及 V1/V2 历史。没有资格请求、任务或 Work。 |

原 B006 的单元／集成方法版本、非法引用和缺包预检证据见 [DEV07](../../M17-M18_DEV07_20261207/initial/B/coverage-final.json)。私有安装包的真实损坏包对照见 [DEV17](../../M17-M18_DEV17_20261208/DEV17-E-B006-root/B006-local/result.json)。另在同一冻结源码复验配置服务、模型编辑器和资格查询的 26 项相关回归，全部通过。其中真实宿主只读拒绝与 SQLite 闭库和原 E 采集互相核对。

E55 的四条供应商和 Profile 关联记录经逐字段核对后恢复到全新资源库，源数据库和正式项目数据保留原样。恢复记录不含凭据。实际提交配置全部来自界面输入。前三次夹具故障依次为数据库脱离资源库身份、SQLite 空 WAL 及共享内存文件、无待提交 WAL 的闲置共享内存文件。第四次驱动只读状态查询漏传 kind，已核原接口的精确入参。四次均未保存 Bot 配置，原错误留档。最终三次启动均正常退出，数据库一致，三个调试端口关闭且无库文件占用。

该 Opus Profile 的 Work 原生执行资格与角色工具权限继续按对应独立用例验收。本轮模型调用为零。

- [实际结果](B006/attempt-005/result.json)
- [模型和两个方法](B006/attempt-005/02-v1-target-and-methods.png)
- [正常重启后](B006/attempt-005/04-after-cold-reopen.png)
- [实际宿主拒绝](B006/attempt-005/05-explicit-unavailable-host-reason.png)
- [闭库与清场](B006/attempt-005/cleanup.json)
- [当前相关回归](B006/attempt-005/ui-contract-regression.json)
- [文件哈希](B006/attempt-005/manifest.json)
