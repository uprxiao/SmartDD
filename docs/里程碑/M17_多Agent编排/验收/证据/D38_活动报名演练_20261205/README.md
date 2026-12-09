# D38 实际证据

结果与验证层级见 [D38 前置实验报告](../../../技研/前置实验与结果_D38_20261205.md)。

- [business-first.txt](business-first.txt) 为本机 28 条真实业务测试；[oracle-negative-fifo.txt](oracle-negative-fifo.txt) 为专门反例，退出失败是预期，未改正式参考程序。
- [contract-first.txt](contract-first.txt) 为 20 条固定数据机制测试；[fixed-scenario.json](fixed-scenario.json) 和 `fixture-work-one/` 保存合成角色事件及实际写出的 7 份 MD 元数据与正文。只有标注 `actual-local-oracle` 的事件引用了真实本机业务测试结果。
- [role-preflight.json](role-preflight.json) 为宿主目录只读核验、实际执行未开始的原因。实际九角色模型调用 0。
- [demo-capture.txt](demo-capture.txt)、[demo.png](demo.png) 为实际本机浏览器截取合成数据的结果。
- [verification.json](verification.json) 由本轮离线复核脚本生成，证据摘要及冻结输入可重验。
