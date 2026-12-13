# M17 A100 与 A101 补丁验证

原 A101 的真实返工拒绝留在 [R466 原现场](../M17-E466-20261213T141539Z-a101-on-retained-project/README.md)。原 A100 软件实测和报告证据留在 [R465 原现场](../M17-UI465-20261213T131751Z-author-current-admission/README.md)。

# 资格续核、QA 登记提示以及真包启动

对原作者在解析启动和恢复原会话结束时丢失共享模型资格加控制复现，保留真实拒绝，原资格可核时继续同一任务和绑定，仍不可核则真实不发行。作者和编排相关软件回归通过 261 项，跳过 1 项。8 项独立证据相关回归通过，类型检查通过。QA 现提示用验证工具直接返回的原操作引用登记，并用登记返回的 ID 提交当前版本逐维判决。

从 R465 复用校验一致的 renderer 和原生资源，重新构建完整 main。签名及六项原生冒烟通过。真包独立空目录启动到首页，并正常退出，模型调用为零。需要继续真实业务闭环。

[实际结果](a100-a101-startup-and-regression/attempt-001/result.json) · [清理回执](a100-a101-startup-and-regression/attempt-001/cleanup.json) · [校验清单](a100-a101-startup-and-regression/attempt-001/manifest.json)
# Bot 宿主工具与计划执行完整文件回归

运行完整宿主工具、计划执行两份测试文件，172 项通过，11 项跳过，零失败。前一轮列出的 8 项定向证据回归已包含在此。本阶段累计相关软件回归共 433 项通过，12 项跳过，实包正式两条仍待闭环。

[实际结果](a100-a101-startup-and-regression/attempt-002/result.json) · [清理回执](a100-a101-startup-and-regression/attempt-002/cleanup.json) · [校验清单](a100-a101-startup-and-regression/attempt-002/manifest.json)
