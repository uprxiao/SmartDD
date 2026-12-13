# A028 · A71 的实际 Git 反例与原结果保留

原 IS02 私有集成测试字节不变。第一次冻结副本遗漏资源，未采集用例。只补齐已核准的资源后再次执行。两个真实本地 Git 与 SQLite 场景通过。

受控 M14 正常完成并输出夹带 JSON 的文本。宿主保留结果，不登记伪造的正式成果，不代为提交。缺凭据结构、旧 SHA、非本次工作副本和 HEAD 匹配但仍有脏字节均被拒绝。真实内容准备后再改变 HEAD，事务中止并清理暂存对象，无成果和相应事件。准确提交作为正对照登记 V1，独审未执行，不能交付。此处的载体身份和授权为受控集成条件，正式界面和实际供应商结果另核。

[实际结果](F4-SUBMIT-REJECTIONS/attempt-001/result.json) · [清理回执](F4-SUBMIT-REJECTIONS/attempt-001/cleanup.json) · [校验清单](F4-SUBMIT-REJECTIONS/attempt-001/manifest.json)
