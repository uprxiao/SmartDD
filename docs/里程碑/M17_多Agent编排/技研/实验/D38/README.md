# D38 实验执行入口

本目录仅为固定合成活动报名与候补管理项目。D37 v0.2 已获用户确认，用户明确要求开始 D38。业务基线见 [spec.md](spec.md)，冻结配置见 [role-manifest.json](role-manifest.json)，实验层级及边界见 [D38 计划](../../实验计划_D38_20261205.md)。

当前状态：部分完成。固定合成项目实际业务 AC01–AC28 全部通过，其中 24 个 HTTP/SQLite 用例和 4 个真实浏览器用例；20 个固定候选合同验证全部通过。真实九角色运行前置受阻，目录 offering 已核，实际角色调用及档位、方法/隔离实证未执行。详 [D38 实际报告](../../前置实验与结果_D38_20261205.md)。

## 本机参考程序

`reference_fixture/` 是本轮协调者自行实现的真实可运行对照软件，独立于 WillYou 生产代码和真实模型角色。只使用 Python 标准库、SQLite、原生网页 JS/CSS，服务仅绑定 127.0.0.1。

启动（使用任意本轮私有合成数据库路径）：

```bash
python3 -B reference_fixture/app.py --db /tmp/d38-demo.sqlite --port 0
```

打开输出的本机地址。数据库只保存本次示例数据，关闭服务后保留。

## 测试入口

在本目录执行以下命令。浏览器用例需要本机已安装 Python Playwright 与 Chromium。本轮实际以无模型凭据的临时环境及只允许 loopback 的系统网络约束执行。

```bash
python3 -B oracle/test_business.py
python3 -B test_fixed_contract.py
python3 -B verify_evidence.py
```

`fixed_contract.py` 和 `run_fixed_scenario.py` 只处理预定义合成事件、固定身份、SQLite 账和本地 MD 文件，无模型调用、命令派发或动态执行。审查结论及角色事件均为合成夹具，独立业务用例执行日志和截图为实际本机结果。
