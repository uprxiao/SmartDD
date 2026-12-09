# DEV108 · M17 正式 Git 实现/集成候选完成状态（2026-12-09）

沿用 R1.0/T2.0/A2.0，优先 M17 的软件协作链。在 [DEV106](../M17-M18_DEV106_20261209/README.md) 实际范围和前置继承合同基础上，补原 A039/A061 的一个真实生产缺口，不改变原批准范围、原型、角色或权限，不把受控软件数据当真实原生资格。

## 原真实缺陷与最小修正

- 现行正式候选核验仅核实际 branch、HEAD、base 祖先及 porcelain 干净。两个完全独立的正常 Git 合成项目真实 merge --no-commit（来源为同树空提交）与 empty cherry-pick 停在操作中时，仍然保持实际原 branch/HEAD 及空 porcelain，但真实 MERGE_HEAD 或 CHERRY_PICK_HEAD 未结束。以实际 M14 注册工作副本、当前冻结 Plan/Attempt、正式 BotArtifactService 提交路径，旧冻结源两项错误接受；预期拒绝而实际不拒的 [原红报告](root-tests/red-focused.json) 和同 [原测试完整字节](root-tests/initial-identical-red-green-test.ts) 保留。所有数据均为新独立本地普通 TXT Git 夹具，原 Native/ACL 非真实供给，不涉及实际用户仓库或外部模型。
- 复用原 A047 清理已存在的 8 项实际 Git 操作 marker 契约，提取为共享只读 git-operation-state.ts：由 Git 自身给出相关工作副本的 --git-path，仅 lstat 判断存在，只有 ENOENT 当不存在，不读取标记正文、不清理、不继续操作。M14 候选首/末核明确检查实际 marker 与 unmerged index，并核实际 branch/HEAD 稳定；输入/冻结范围读取后再核实际根/common、branch、HEAD、工作树干净及未结束操作。正式 submit 现有原事务内第二次真实核验仍有效。此为候选发布/收口检查而非 live integration 工具权限门，不阻断已获准作者正常处理自己的 Git 操作过程。
- 普通 M14 的提交终态、原 checkMerge 与工作副本清理共用同一已知实际 Git 状态来源；既有普通 M14 等价补丁/独立非受管操作语义不改，不以其代正式 Candidate 全谱系。已封存历史对象读取仍以原不可变 SHA/既有权限独立核，不受今日另一工作副本运行状态污染。没有新工具授权、Git 实际写入、宿主自动解决冲突、项目代码执行、放宽原 NativeDocumentWork 对未获准 implementation/integration 的明确拒绝；提交范围仍按 DEV106。多次只读观察不是 OS 原子锁，也不声称覆盖所有未来外部并发写入。
- 根 [同原测试字节初绿](root-tests/green-focused.json) 2/2；最终扩充原一次干净 proof 后进入真实未结束操作的独立最终输入核验，以及显式正常 owner 完成后精确候选唯一保存，[最终定向](root-tests/final-focused.json) 2/2。拒绝前后原 Git HEAD/index/marker 与父仓库未提交合成文件字节不变、5 组实际业务表行数不变；正控仅实际正常 owner 收尾后才封存单一版本。最终冻结源 [相关27文件](root-tests/related-paths.txt) [782通过、3原条件跳过、0失败](root-tests/related.json)，Node/Web 类型检查均0。

## 独立实际业务边界补验

[只读合同核对](independent-review.md)；[独立 v1 原三阶段结论](independent-ordinary-git-v1/evidence/04-summary.json)；独立私有真实两个已登记 linked worktree。在另一个 A 已合法封存真实本地 Git 产物后，B 普通 owner 的真实 cherry-pick 冲突、实际解冲突并 stage 但尚未完成、显式正常 continue 三阶段依次观察。未完成两次实际 GitWorkspaces.checkMerge false，完成后真实 true；A 原已封存 base/head/tree 与当前证明保持精确。全部170物理表和实际 Git HEAD/index/refs/登记/文件逐核前后相同，只有 B owner 合法显式步骤产生预期变化。独立 runner 1/1、类型0，原 worker PID32694 ESRCH、准确 DB SHA/dev/ino/size 不变、无 sidecar、quick_check ok/FK0、无实际供应商或真实 Native。见 [三阶段证据与闭库](independent-ordinary-git-v1/evidence/independent-closed-green.json)、[协调者物理复核](independent-ordinary-git-v1/evidence/coordinator-exact-resource-release.json)、[安全白名单](independent-ordinary-git-v1/safe-archive-whitelist.json)。独立 v1 只证明相关同源共享状态逻辑；最终 v2 扩充的 final scope 原件由根正式回归核实。

仍无真实受准 software author、真实独立技术/业务复审、真实集成/QA实际运行及 A061 原真实崩溃窗口的全合同证据，原 Native/系统安全授权等待仍按 DEV107，不绕。正式整条新增通过 0；不要求重复已验的受控局部。

## 现行隔离测试包
- 378项冻结源码/定稿资产，[源码清单](DEV108-source-manifest.json) SHA 4aa1581e67dc92b8491004bad20acf64ba0f938147a99e05738fb316ce09bf5d，[可恢复覆盖](DEV108-source-overlay.tar.gz) SHA ff1b70da0056fcc884f9e2d19028fe23514ade034de7c492c4ada7a4e4332327；6项实际源码/测试路径均与 Git 暂存、冻结源与私有生产包源逐 SHA 一致。旧源/旧包及实际 red 原件不改。
- 私有试验包 DEV108-release/mac-arm64/WillYou.app，[实际构建/6项 native smoke](build/output.txt) exit0；原锁定 LibreOffice 官方 DMG 与17610项实际准备资源校验。ASAR e5a866a38c4ecde634253a9e44f4f79551b511a378dd5715c545e91490277140，实际程序 7ce90ea66bf89d7dc179cb59ffd205c85a35abcbd045926bc5e5537b5384cb09、新 main b35ae852e99eade37484cba6e469ede41abba9ad7a5268bd87fe4937ed4c13d9。24项 main/preload 只有 main/index.js 变化，733 项 renderer 文件与 DEV106 逐文件逐字完全相同、native helper 身份旧哈希连续；[实际包与源/暂存逐项验证](build/packaged-hashes.json)。原现行受管未准 project/write guard 在实际 main 中仍在。不同宿主代码不复用旧证明成当前真实资格，非本轮真实App E 或 S。未安装／打开日常App、不提交推送或发版。
