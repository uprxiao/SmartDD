# M17 固定软件测试运行器与终版复验

2026-12-09，macOS 26.6.1 arm64，`feature/0.1.8`，Git `8acea80a7f27a85499dd20c9b18f88c815c0c067` 加[本轮构建源码覆盖](A041/package-source-delta.sha256)。正式用例状态见[联合执行账](../../../执行与缺陷记录.md#m17-正式-a20108-条)。

## A041 独立 Node 运行器

- 从 Node.js 官方制品核对 Apple Silicon 和 Intel 档案摘要、实际执行文件 SHA256、动库清单、Developer ID 签名及原始许可。两种架构都只依赖系统库。Apple Silicon 下使用同一正式宿主实现和受控 Work 前置实跑。Intel 已核制品哈希、架构和签名，仍待对应机器运行。[上游发行与档案哈希](https://nodejs.org/en/blog/release/v24.24.0) · [Apple Silicon](A041/download-arm64.txt) · [Intel](A041/download-x64.txt) · [签名](A041/codesign.txt)
- 官方 Node `v24.24.0` 在现有 macOS 隔离和 Node 权限下执行同一真实 Git 候选。通过正确的标准输入/参数对照，禁止快照写入和原工作树读取，允许单独临时目录读写，原工作树未变。用例保持原同 ID 改预期和缺用例块两条负向，均拒绝签发。第一次私有夹具改制品时遗漏原样本路径，修复前后的文件均留档。[夹具原失败](A041/standalone-node-fixture-red.vitest.json) · [实际运行](A041/standalone-node.vitest.json) · [原始报告](A041/live-software-role-gates.json) · [错预期](A041/v2-wrong-expectation-actual.json) · [缺用例](A041/missing-block-actual.json)
- macOS 安装包构建从锁定制品提取同架构的 Node 与许可证，验证并保留供应商签名和原字节。应用的运行授权验证只接受该固定资源路径、锁定执行器摘要和零额外本机库，实际执行器继续校验物理字节和隔离。新实包保留 Node 可执行文件和许可证的原摘要。已从包内真实启动这一运行器，用应用同一授权校验重新通过三项宿主测试。新 App 的 Bots 页面和正常退出通过。747 个编译条目中只有主进程变了。正式软件作者的项目写入和原受理事务签发、独立 QA 业务链仍有缺项，A041 保持阻塞。[包标识](A041/package-verification.json) · [实包打开与退出](A041/package-boot.json) · [包内运行器复验](A041/from-package.vitest.json) · [包内运行完整回执](A041/from-package-runtime.json)

## A107 工具协议和实际 macOS 负控

- 当前验证器拒绝错误执行器摘要、同一真实 Git 树的冻结文件缺失、错误摘要长度、字符串退出码、布尔 stderr 和混入其他层级的字段。首次夹具用异常类名猜测类型，修复后用原 Zod 判据和完全相同输入通过，无新增运行根。[原夹具断言](A107/local-preflight-red.vitest.json) · [前置复验](A107/local-preflight-green.vitest.json) · [实际原件](A107/production-preflight.json)
- 实际从允许库中去掉必须加载的 `libnode.147.dylib`，启动失败且原样保留。恢复后，在同一 Git SHA 上核实多字节与转义输入通过、退出 0 但缺输出判定失败、输出截断判定未知。硬只读和私有临时目录可写均实测，原 Git 不变且测试目录清空。此组专门核含外部依赖的运行器及失败边界。[缺库启动](A107/system-loader-observation.json) · [实际输出与退出](A107/system-validator.json) · [独立核对](A107/independent-system-audit.json)
- 固定验证器已校准。原步骤 1、2 仍需把已核运行环境和当前实际原生作者及独立 QA 的正式受理绑定起来，A107 保持部分通过。

## A015 与 A080 实包回归

- 在实包 `f3dce96…` 中，两次打开同一隔离库重新查询 A015 的全部 10 项历史。两个过期请求及原回执保持原字节，全程没有新 WorkRun 或实际原生任务，两次 App 正常退出。[原查询与退出](A015/result.json)
- 同一版实包的 A080 最终 11 项界面动作均通过，核了群内四个板块、单次和 V1/V2 历史、V1 的 526 条原记录、当前成果，以及从原普通任务进入同一 Work/Attempt/Turn。测试前后业务账哈希一致。前两次驱动因标题定位和异步摘要读取失败，最后通过明确的实际渲染条件校正。App 私有任务最终由原进程句柄清理，未取正常退出作为证据。[实际界面](A080/result.json) · [原尝试清单](terminal-recheck-manifest.json)
- A015 和 A080 在原 A2.0 账上已通过，本轮补当前构建的 E 证据。A046 仍欠正式软件交付的真实负责人复盘与反馈，其 F2 用例继续保留。

## 回归与类型检查

主进程和前端类型检查通过。本轮定向回归 145 条通过、0 失败、11 跳过，新增覆盖运行器地址、摘要、附带库和符号链接错误。发行脚本回归 15 条通过。[回归结果](A041/regression.json) · [类型检查](A041/typecheck.json) · [发行脚本回归](A041/release-regression.txt)
