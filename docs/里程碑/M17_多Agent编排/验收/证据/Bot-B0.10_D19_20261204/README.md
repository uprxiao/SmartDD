# Bot B0.10 · D19 真实中等项目研发链前置实验

2026-12-04；M17 R0.14 / M18 R0.11；独立合成「物料库存管理系统」，非 WillYou 生产实现、正式团队运行或打包 App 验收。依据用户“符合我的预期，你开始测试验证吧”的授权。本轮到达预设原生请求上限，候选软件已实际启动并复验；**新版本的指定评审/最终交付门仍未通过，不是已交付的软件或全链路验收结果。**

## 快速入口

- [D19 实验与结论](../../../技研/前置实验与结果_D19_20261204.md)
- [实验边界](evidence/experiment.json)、[实际项目简报](evidence/initial-brief.md)、[冻结 TEAM/Bot/模型/方法配置](evidence/team-config.json)、[实际负责人计划](evidence/lead-plan-current.json)、[冻结业务规格 23 条 / 29 AC](evidence/spec-v1.json)、[已通过当前架构规格复审的设计](evidence/artifacts/arch-composed-v2.json)。
- [逐个真实请求、判定与清理汇总](evidence/verified-summary.json)、[宿主任务状态与评审轮次](evidence/host-state.json)、[到达限额和未完成事项](evidence/cap-disposition.json)。
- [当前实际源清单与 SHA](evidence/artifacts/diagnostic-a4-b2-manifest.json)、[可运行实验源](source-versions/diagnostic-a4-b2/app.py)、[实际测试 Bot 生成的脚本](qa/team-tests/tester-plan-v1/test_api.py)。源是原 Bot 逐次提交的内容经精确所有权检查后无人工业务代码改写地落盘组合；该诊断快照不是负责人的正式 T09 集成锁。

## 最新候选 A-v4 + B-v2 的真实本机诊断

| 证据 | 结果与边界 |
| --- | --- |
| [独立 HTTP/SQLite/重启](evidence/actual-verification/diag-a4b2-api/result.json) | 31/31（29 原 AC 的接口/数据检查及额外两个边界）；真实 loopback、独立 DB |
| [实际浏览器](evidence/actual-verification/diag-a4b2-ui-v3/result.json) | 16/16，页面错误及外部请求为 0；[筛选驱动修正](evidence/ui-driver-correction.json)、[加载前置修正](evidence/ui-driver-loading-correction.json) 前的红分别原样留存 |
| [测试工程师原测试脚本](evidence/actual-verification/diag-a4b2-team/result.json) | 17/17 实际情形，原脚本不改 |
| [研发标准库自测](evidence/actual-verification/diag-a4b2-self/result.json) | HTTP 11/12、查询 8/8、重启 5/5；[404/405 实际只读核对](evidence/actual-verification/diag-a4b2-readonly-route/result.json) 仅证实均不修改数据，不能取消原失败 |
| [研发 Python 浏览器自测](evidence/actual-verification/diag-a4b2-author-browser/result.json) | 实际执行但 setUp 回调与已安装 Playwright 不兼容，0/1；[独立浏览器环境探针](evidence/actual-verification/author-browser-sandbox-preflight/result.json) 通过。独立 Node UI 结果不冒称此原测试通过 |
| [针对性写响应/HTTP 4 项](evidence/actual-verification/diag-a4b2-defects/result.json)、[数值边界 2 项](evidence/actual-verification/diag-a4b2-number/result.json)、[物料标识边界 6 项](evidence/actual-verification/diag-a4b2-id/result.json) | 全通过；分别保留旧版原红 |
| [统计服务端错误真实界面](evidence/actual-verification/diag-a4b2-stats-edge/result.json)、[真实停止本机服务后的界面](evidence/actual-verification/diag-a4b2-disconnect/result.json) | 各自通过；前者保留旧卡片并提示未更新，后者清除旧结果并提示无法连接 |

实际截图（1440×900、合成库存系统，非 WillYou 原型）：[物料分页](evidence/actual-verification/diag-a4b2-ui-v3/materials.png)、[低库存](evidence/actual-verification/diag-a4b2-ui-v3/stock-low.png)、[流水](evidence/actual-verification/diag-a4b2-ui-v3/movements.png)、[统计](evidence/actual-verification/diag-a4b2-ui-v3/stats.png)、[错误日期](evidence/actual-verification/diag-a4b2-stats-edge/stats-date-error.png)、[实际断开服务](evidence/actual-verification/diag-a4b2-disconnect/actual-disconnected.png)。

## 实验复查和本机试用

本机任务不需下载新的应用依赖（Python 标准库及 SQLite）。要单独体验合成业务样例，可在本目录的 `source-versions/diagnostic-a4-b2/` 下使用独立新 DB 路径和未占用端口启动：

```sh
DB_DIR=$(mktemp -d)
python3 app.py --db "$DB_DIR/stock.sqlite3" --port 18765
```

访问本机 `http://127.0.0.1:18765/`；不对外部署。测试服务本轮均已关闭，非保持日常浏览器/项目数据。独立测试脚本及隔离驱动在 [harness](harness/)；原生实验复现需相同已授权本机 Profile、D15 完整候选包及本机路径/执行器环境，本档不附真实凭据或运行时 HOME；不得据此无条件重发原请求。真实 native 用户消息/实际工具/结果与脱敏 RPC 保留在 [turns](evidence/turns/) / [native](evidence/native/)。大体积重复的已脱敏原生事件采用无损 gzip，原始 SHA 及压缩文件映射见 [归档校验](archive-verification.json)。`SHA256SUMS.txt` 核验归档字节，不包含自身。

本轮未更改产品 UI/生产代码、未创建正式发布、未将原型或此独立试验计入正式 M17/M18 通过数量。
