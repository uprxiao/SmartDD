# D21 独立验收 oracle

本目录仅供实验宿主与经过批准的复核执行路径读取。**严禁复制进作者工作树或作为作者提示词。** 作者可见业务 spec.md 与自身测试；oracle 只判定对外行为，不规定实现。

## 从实验宿主运行

在项目仓库根目录，将 --project 显式绑定独立集成 worktree：

python3 -B -I docs/里程碑/M17_多Agent编排/技研/实验/D21/oracle/run_oracle.py --project /private/tmp/willyou-d21-.../integration --json-out /private/tmp/willyou-d21-.../evidence/oracle.json

- 默认执行 AC01–AC28，stdout 为 JSON，退出 0 仅代表该次所有选定 AC 通过；非 0 必须保留 report，不论 FAIL/ERROR/SKIP。
- --ac AC01 AC02 AC03 可精确选择复核适用判据；局部判据通过不等同集成 28 条通过。
- --list 在没有候选项目时验证 oracle 发现数量与 ID，不表示业务通过。
- 测试使用临时 SQLite 数据库，真实本机 127.0.0.1 HTTP 随机空闲端口。非 loopback 验证在不实际绑定外网地址的情况下进行。
- AC01–03 可独立验证领域；AC16–19 可独立验证 SLA；AC04–15 依赖完整业务服务/存储，AC20–28 还依赖报表/HTTP 模块。
- AC14/15 使用独立连接和真正并发线程；AC21 精确比较到期同秒与多一秒；AC22–28 使用真实 HTTP 请求。
- run_oracle.py 仅负责调用与结构化计数；不得修改判据以迎合候选实现。任何 oracle 缺陷都应保存原红与独立修订记录后重新冻结。

作者测试另行在候选工作树运行 python3 -m unittest discover -s tests。不要拿作者自测结果冒充独立 AC。
