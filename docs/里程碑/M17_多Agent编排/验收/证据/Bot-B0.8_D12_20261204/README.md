# Bot B0.8 D12：顶栏原型与前置专项测试证据

- [统一技研结论、实测明细、剩余技术专项](../../../技研/前置实验与结果_D12_20261204.md)。
- UI：Playwright headless Chrome 1440×900 dark、980×720 light；[topbar.mjs](ui/topbar.mjs)、[2 组结果](ui/topbar.log)；[D11 群 5/5 回归](ui/regression/results.json)、[旧 M14 终端开关复验](ui/m14-legacy.log)、[模型绿测](ui/unit.log)、[构建](ui/build.log)。无页面异常，D11 回归无 HTTP≥400 或外部请求。截图见 [M18 B0.8](../../../../M18_Bots数字员工/原型/截图/Bot-B0.8/)。
- [真实 M14 服务及 A/B 实验报告](delegation/README.md)，最终 220 passed/1 conditional skipped、定向 1/1。保留初次外层 zsh 退出失败与 probe 驱动字段误读的真实红测，复跑 exit 0。
- [追加实际委派→候选审核账桥接](delegation-bridge/run.log)，1/1，实际 M14 binding/attempt 与 artifact SHA、显式 typed verdict，真实模型未调用。
- [追加 Work→真实文件 scope/原生只读桥接](workspace-bridge/result.json)，1/1、5 判据，候选映射与真实文件原语。
- [真实工作区/Skill/版本候选报告](workspace/REPORT.md)，128 个真实模块用例通过（3 packaged watch 未执行），10 项候选通过。
- [项目复核账 SQLite 候选](review-contract/review-contract.py)，[12/12 结果](review-contract/run.log)，测试目录临时、真实 DB/进程，身份和授权为合成测试输入。
- [源基线](base-commit.txt)、[源码 SHA](source-sha256.txt)、[截图 SHA](screenshot-sha256.txt)。D11 已归档 [B0.7 源码](../Bot-B0.7_D11_20261204/prototype-source.patch)，本轮只改共享原型，实际生产源未修改。D12 补丁见同目录 prototype-source.patch（基于同一 HEAD，包含 D11 已暂存原型）。

以上是 P/U/T 实验，原始脚本路径按执行环境记录，重新运行需改私有输出路径并避免覆盖旧证据。没有真实外部模型调用、未进行正式产品开发/发布/打包 App 验收。
