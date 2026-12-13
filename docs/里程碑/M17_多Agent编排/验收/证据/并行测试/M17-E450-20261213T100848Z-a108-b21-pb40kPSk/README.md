# B21 实包夹具字段预检停点

本机合成供应商初始化提交携带了只适用于目录结果的来源值。原保存入口正确拒绝，未创建供应商，应用正常关闭。

[实际结果](a108-b21-isolated-app-catalog/attempt-001/result.json) · [清理回执](a108-b21-isolated-app-catalog/attempt-001/cleanup.json) · [校验清单](a108-b21-isolated-app-catalog/attempt-001/manifest.json)
# B21 实包输入单位复验停点

原真实界面按标准语义将不带后缀的数值解释成千 Tokens。已持久化的数值能独立复核，驱动的预期单位用错。随后以现行解析器核过带 T 的精确输入，旧隔离库和原记录保留。

[实际结果](a108-b21-isolated-app-catalog/attempt-002/result.json) · [清理回执](a108-b21-isolated-app-catalog/attempt-002/cleanup.json) · [校验清单](a108-b21-isolated-app-catalog/attempt-002/manifest.json)
# B21 保存、刷新、冷重启与未知容量实包复验

签名 App 从真实设置界面保存明确的 777000T，合成目录由 128000 更新为 192000 后保留手动值。同一物理 SQLite 库冷重启仍显示手动值及另一个模型的未知容量提示。通过真实界面恢复自动值后显示 192000。两次准确隔离 App 均正常退出。测试目录仅允许两次本机读取。

[实际结果](a108-b21-isolated-app-catalog/attempt-003/result.json) · [清理回执](a108-b21-isolated-app-catalog/attempt-003/cleanup.json) · [校验清单](a108-b21-isolated-app-catalog/attempt-003/manifest.json)
