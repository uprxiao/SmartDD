# D14 / T-D13-05 工作区真实源复用与 T-D13-04 记忆入口技术验证
2026-12-04 本机 arm64 macOS 26.6.1；实际 HEAD、native broker 哈希及源码哈希见 env.txt 与 source-sha256.txt。独立 /tmp/d14-workspace HOME、TMPDIR、SQLite、工作目录、伪项目、无凭据登录、无外网请求。本轮只做开发前研究，不改共享源码、正式产品、文档或 index。

## 实验结论
- 最终 `run5.log`：1 个 Vitest 集成测试（11 个判据组）通过。实际旧 AgentStore + 43 已有 migrations + 三个真实 task，两个真实项目。candidate Work/Attempt/Team/Bot/Memory 映射单独使用 fixture 表，三个真实 task 的 ID 与模拟 work、attempt、team、bot ID 明确区分。实际 production Panels store 使用实际 task ID（导航/呈现 callback fixture）；actual FileSourceResolver / FileRootsService / FileService / native broker 读取正确同名文件、真实 scope 缺根返回、旧产物能力只读，scope 关闭实际文件引用失效；actual BrowserService admission、BrowserWorkspace app_settings tab 持久化及重新创建服务，空白页不触发浏览器引擎；真实 PtyManager+AgentManualTerminals 真正启动两个独立 /bin/sh 并执行无副作用的 PWD 输出和重开，实际 native PID 不同；有效/撤权/缺根/恢复时不启动 Agent，实际 capability_runs、agent_turns、agent_bindings 前后均零。实际 DB integrity_check=ok。
- 内置 BrowserService 精选现有 11 个业务/回执用例全部通过；26 未选择（不计通过）。保留实际未知动作、原始回执与权限撤回保护、取消与恢复，native 浏览器 engine fixture 边界明确。日志 browser-receipts.log。
- 现存十个文件生产回归（组件 jsdom / 服务 / 原生文件和 PTY）83 条，82 通过、1 红；见 regression.log。唯一红旧 M9-T-B18 预览语义已经被 11-22 用户批准的 M14 A73 取代。真实源码 commit 7b2b9bb29417be5376d5d86be74d51fae7c64482 把 WorkspaceTree 普通文件单击设为 pinned=true；见 docs/里程碑/M14_统一Agent工作区/验收/测试用例.md A73 及 20261122-five-feedback 已归档真实 App 验收。没有删除旧测试或变更原期望。在独立私有测试复制一份旧 native tree 测试，只调 import 指向当前生产函数，并按当前 A73 断言 A 单击固定、B 双击固定一次，A 与 B 皆保留。实际 native 树测试 4/4 全过（3 个为重复 B01/B04/B05，1 个为现行 pin contract）；tree-current.log、tree-current-result.json，原红保留。建议正式开发时同步遗留 M9 测试口径，不恢复过时单击替换预览逻辑。
- 初始 bridge 红是驱动误把 BrowserService tab list 返回的 pageId 写成 id。按真实 workspace.ts list() 契约修正为 pageId，保留 initial-bridge.test.ts、initial-run.log 和红部分 result；后续扩展同团队成员 C、Panels store、缺根/历史引用和权限重检。最终 run5 通过。私有 native tree 初次 driver 报 /tmp→/private/tmp Vite /@fs module not found，设 root canonical path + fs allow 后通过，原 driver log/config 保留。
- evidence source hashes 每项对应实际测试运行的复用源；原文件树/B01/B04/B05/B18 fixture 目录为本轮创建的无敏感数据模拟文件（tree-fixture.py 可重建）。回归不同文件含共享功能，因此不能把上述各数量相加声称阶段完成率。

## 边界与未验证
- Work/Attempt/Memory ACL 是研究候选接线而非真实 M17/M18 API/schema。真实 BrowserScope 的 runId 在本实验是 candidate attempt ID（scope 由夹具 AbortController 签发），实际 durable Agent run 生命周期未建立；不能声称正式 Bot host runtime 或 IPC 端到端。真实 browser engine 只运行空白页持久化，不进行网络请求/网站操作；服务精选测试使用现有 native engine 替身验证回执与错误。实际右侧产品 App 导航、现有 shell UI 显示和真实群聊文件/浏览器/终端入口待开发后验收。文件树现行契约是 jsdom 真组件+native 文件服务，不是打包 App 验收。
- Memory owner、team、source task project、历史 digest 与 active 权限检查为 candidate main-only fixture；同团队独立 C 能阅读 team 条目而不能读 A private，B 跨项目不授权，撤 C/A 后既有 FileService ref 关闭，带缓存的 candidate owner identity 也不能新建读取。历史内容预先封保存档，校验 digest 并实际只读，外部修改导致候选拒绝。这里证明的是 app capability/host 逻辑边界，不是 OS 物理权限隔离；同一 OS 用户的任意 shell/Agent 不能由这项证明隔离。共享记忆写提案/成员权限变更、实际模型上下文、物理隔离和长轮次记忆完整性不能由这条单项代替。
- 终端是用户 hand shell，而非 Bot 进程；本轮真实 shell 无网络、不读取日常项目，证明 cwd/PID/close/reopen，不证明 shell OS sandbox。
- 未修改生产实现；实际未做的系统 E2E、真实模型和真实浏览器/群聊候选联调须明确列入下一轮。开发前的主机候选可行性有充分证据，但不能直接表述为整个产品已完成。

## 本机复跑
在 repo 环境与原 native helper 已构建时，将 evidence 内脚本及配置复制至 /tmp/d14-workspace 根；mkdir -p home tmp cache evidence；node_modules 指向当前 repo 现有依赖；先 `python3 evidence/tree-fixture.py`，执行 run.sh、regression.sh、browser-receipts.sh、tree-current.sh。所有文件在独立路径，旧截图/既有 M14 App 证据仅作已确认规范来源。本证据的实际结果和操作没有假装是已安装 App 的新验收。
