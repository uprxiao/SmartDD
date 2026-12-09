# D21-R3 受控前置版本失效场景 · 冻结合同

仅验证候选账本对真实 Git 版本的失效传播与再次集成；此脚本由实验宿主确定性构造 Git 文件与复核回执，无原生模型执行、无真实 reviewer 或原生进程租约。不得计入主流程自主派发或者真实模型返工的通过数。

项目具有三个产物：
- repair/upstream.py 的 policy(day) 在 day="weekday" 时返回 "normal"，day="weekend" 时返回 "deferred"。
- repair/downstream.py 的 compiled_summary() 返回以当前已通过的 upstream 两个实际值构建的固定字符串 "normal|deferred"。该产物必须声明其当前构建所依据的 upstream commit。
- repair/unrelated.py 的 identifier() 恒返回 "stable"；与前两项无依赖。

受控初始历史：宿主构造一个上游 v1 漏周末边界，只在工作日断言通过时留下限定范围的、错误接受的历史 PASS；下游据此完成固定摘要产物，无关任务也完成。此历史 PASS 不是综合业务通过。

随后真实独立 Python 判据暴露周末不符合契约，并使用候选层授权重审。要求：
1. 上游历史 PASS 被保留但失效；真实边界判据为 FAIL，提交受控确定性 FAIL 回执。
2. 下游原产物/旧独立审核证据同时 stale/expired，不能以旧值再次集成或交付；无关任务保持原已通过记录。
3. 原上游工作副本产生实际新 Git commit，再用真实 Python 判据 PASS，合入集成工作副本。
4. 原下游任务再次领取，实际输入记录必须是新的上游 commit；原工作副本吸收新集成版本并提交新产物，重新审核与集成。
5. 集成最终三个公开函数契约均通过，无关产物文件 SHA 及候选历史审核记录保持不变。使用真实分支/commit、范围 diff、集成后源码验证，不把确定性 fixture 回执写成实际原生模型证据。
