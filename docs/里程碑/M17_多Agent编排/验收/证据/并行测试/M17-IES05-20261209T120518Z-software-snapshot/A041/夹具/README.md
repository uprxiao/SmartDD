# A041 精确 Git 字节与固定 Node 配方夹具

2026-12-09，本机 macOS arm64。夹具仅使用私有 Git 仓库、固定合成输入和本机 Node/Python。没有真实模型、外部网络、账号、日常应用或工作资料。

## 可直接取用的固定 Node 配方

工作副本位于 `node-fixture/worktrees/`，精确对象副本位于 `node-fixture/snapshots/`。用 Node 启动目标 `tally.mjs`，工作目录为相应精确快照，业务 argv 为空。原输入是 `input.json` 和 `rules/limit.txt`。固定期望为受控报告的 `{"due_count":3}`；期望由启动者验证，目标 stdout 本身仅是原观察。每个候选的实际 commit、tree、原工作树 SHA、命令、输出和状态均列于 [Node 结果](node-fixture/result.json)。

| 正向及负向 | 精确候选 commit | 实际观察 |
| --- | --- | --- |
| `pass` | `571079bb4e9ef95d660b8691695e77deca5438a7` | 出口 0，`due_count=3`，PASS |
| `fail` | `5b59d3b97c7486c8059190a8ca590c7e72dec3e4` | 出口 0，`due_count=1`，与独立期望不符，FAIL |
| `blocked` | `c351c4db7e6ab0da1d795b9a036bbddcc0d5ec0a` | 必要规则文件缺失，出口 73，BLOCKED |
| `archive-attributes` | `622671d09d310b47d6c97eeea2a195f7093f2977` | 从精确对象派生得到 PASS。同提交的实际 `git archive` 漏掉 `rules/limit.txt`，改写 `stamp.txt` |

[对象投影生成器](prepare.py) 从 `ls-tree` 取普通文件名与 blob，并将 `cat-file` 原字节独占创建进独立快照。逐字节比较作者文件，保留 Git HEAD、git tree、`git status` 和物理内容变化。Git 命令接受固定 argv、局部配置与无外部协议。`git archive` 部分只比较已知夹具 tar 内容，样本中合法 `.gitattributes` 分别触发 `export-ignore`、`export-subst`。因此产物 SHA 与 tar 只可共同做核对，不能把合法的 raw tar 自动当 Git 树逐字节副本。生产可直接按真实 blob 导出，或严格对照 tar 内容与 Git 树、检测差异即阻塞。

[实体化别名补证](case-alias/result.json) 的独立 Git tree 同时含 `Case.mjs` 和 `case.mjs` 两个有效且不同的 blob。本机两路径落同物理名。独占创建拒绝第二项、第一项未被覆盖。该样本只针对实体化，不是已干净检出的作者候选。生产应在创建阶段保守拒绝物理别名或在独占创建失败后整体放弃，保留精确失败；逐目录实体与权限也须核对。

## 只读与 scratch

[Node 权限额外探针](recipes/a041_node_permissions_probe.mjs) 通过同一真实 `pass` 快照的源文件读取，尝试以写入模式打开快照及作者 `tally.mjs`，并在另一个私有 scratch 下新建、读回、删除固定 canary。使用本机受控 Node `--permission`，两个受保护路径均返回实际 `ERR_ACCESS_DENIED`，scratch 写读成功，源码摘要相同。这是运行时权限的实测。原守卫使用仅打开写权限，失败不会改动作者文件。

[严格 Seatbelt 试验](node-seatbelt-result.json) 不附带 Node 权限参数，准备了明确 allowlist、无网络、仅 scratch 可写的独立 profile。当前脚本环境返回出口 71 `sandbox_apply: Operation not permitted`，未启动 Node。保留真实阻塞与 [首次运行库清单解析失败](seatbelt-attempt-01/node-seatbelt.log.txt)。前一轮真实 Mac S 历史仅适用其合成 Python 候选，本轮不另计系统权限通过。后续正式验证应从同一生产实际 OS 启动器使用此探针，记录实际终态和有界清场。

## D22 组件复用及边界

D22 `preflight/runtime-policy.mjs` 的固定 argv、实际原作者 clean HEAD 前后核、普通 Git 文件枚举边界、私有 scratch 与明确退出记录可作为实现依据。旧 `git archive` 检查不足以证明物理字节等于 Git tree。本地 Python 解释器路径、默认允许读取及仅限制部分网络等属于实验前置，不继承到产品权限。生产最窄入口应继续用原有效 ArtifactVersion 绑定当前 SHA/树、实际作者、只读快照和固定配方；确认命令原输出后按另一份宿主可信期望判定。出口 0 业务 FAIL 已有可复案例。

[Python 交叉对照](result.json) 保留作者命令、独立标准库 oracle 和同一归档差异。Node 样本没有依赖安装、shell、供应商或后台进程；两组候选及精确实体保留供同批独立验证。要重新生成可将 `prepare.py`、`prepare-node.py`、`probe-case-alias.py`、`run-node-seatbelt.py` 与 `recipes/` 复制到新私有 `willyou-a041-exact-fixture-*` 根，在其中执行对应一次脚本。脚本对同根已存在候选报错，避免覆盖取证。见 [清场与保留](cleanup.json) 和 [哈希汇总](manifest.json)。
