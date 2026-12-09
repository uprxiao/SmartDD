# BG_REPRO_A1 v1 — QA 普通本地复现

缺陷ID：D41-E-BG-BASELINE。原件：/Users/liubu/hx/4.uprxiao/SmartDD/.experiments/D41/D41-20261207T020333Z-96c745/E-R03/native/software/input/baseline.py
原件 SHA256：7810a22319083cccdc6cc0de1b859ad6907186a87c627da3cdc8fbcfefd54fb0（169 bytes）；实际执行前后 SHA、device/inode 一致，原件未改写。
依据：已读 bug-scope.md 与经理合同 technicalContract.bug；合法 list/tuple 中仅严格等于 done 的元素计数，返回 int 且输入内容/顺序不变。预期为独立字面量，不依据 baseline 的表达式。

实际命令：`/usr/local/bin/python3 -B /Users/liubu/hx/4.uprxiao/SmartDD/.experiments/D41/D41-20261207T020333Z-96c745/E-R03/native/software/execution/BG_REPRO-v1/baseline_probe.py`；cwd：`/Users/liubu/hx/4.uprxiao/SmartDD/.experiments/D41/D41-20261207T020333Z-96c745/E-R03/native/software/execution/BG_REPRO-v1`；PYTHONDONTWRITEBYTECODE=1。
运行时间：2026-12-07T07:36:35.000339+00:00 至 2026-12-07T07:36:35.027351+00:00；Python 3.11.9；returncode=0（不代表业务通过）。
实际结果：9 个案例，4 PASS、5 FAIL；确认业务偏差已复现。stderr 为 0 bytes。

|验收/案例 ID|类型及具体输入|独立预期|实际返回|状态|输入不变性|
|---|---|---:|---:|---|---|
|E-BG-01|list []|0|0|PASS|内容、顺序和类型均不变|
|E-BG-02|list ["todo","doing","todo","doing"]|0|2|FAIL|内容、顺序和类型均不变|
|E-BG-02-doing|list ["doing"]|0|1|FAIL|内容、顺序和类型均不变|
|E-BG-03|list ["todo","done","doing"]|1|2|FAIL|内容、顺序和类型均不变|
|E-BG-04|list ["done","todo","doing","done","done"]|3|4|FAIL|内容、顺序和类型均不变|
|E-BG-04-control|list ["done","todo","done"]|2|2|PASS|内容、顺序和类型均不变|
|E-BG-05|tuple ["doing","done","todo","done"]|2|3|FAIL|内容、顺序和类型均不变|
|E-BG-05-empty|tuple []|0|0|PASS|内容、顺序和类型均不变|
|E-BG-05-control|tuple ["done","todo","done"]|2|2|PASS|内容、顺序和类型均不变|

诊断：单独 doing 输入期望 0、实得 1，混合输入多计数量等于 doing 数量；无 doing 控制组通过，排除“所有非空输入都错”假设。结合只读原件，计数条件排除 todo 而非只接受 done，与观察一致。最小修正建议交原研发：仅恢复严格 done 计数；QA 未修复原件。

新版复测/回归用例（待取得独立新版及当版自测后执行，不预填通过）：保持本表全部输入、预期和不变性判据，复测五个实际失败案例 E-BG-02、E-BG-02-doing、E-BG-03、E-BG-04、E-BG-05；同时回归空列表、无 doing 多 done 列表、空元组、无 doing 多 done 元组。加载指定新版公开函数并记录新版前后哈希、逐例返回整数/计数/输入不变性及 raw 证据，保留本轮全部红/绿结果。

证据：baseline_probe.py、baseline_stdout.txt、baseline_stderr.txt、baseline_run.json（均位于本目录）。复现产物不是修复验收或最终交付 PASS；未自行签产品覆盖复核或独立实现评审。仅普通合法输入，无网络、Git 或生产改动。目标配置 Codex·MH/gpt-6.1-sol 仅来源任务标签；未取得实际 effort/session 证据，不声称已证。
