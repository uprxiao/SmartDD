# DEV47：自然文档成果标签真缺陷修正与当前冻结包（2026-12-08）

[DEV45 原真实候选](../M17-M18_DEV45_20261208/README.md) 的合法 `artifactType:'text/markdown'` 使原冻结 driver 保护停；真实独立计划已 validated、尚无正式 Run。源检查发现 [DEV44](../M17-M18_DEV44_20261208/README.md) 新直接单人文档完结通知错误要求 `artifactType==='document'`。共享合同容许领域短标签；实际私有文档准入、成果保存、确定性文本验证由原冻结模板、访问策略和精确原产物/type 关联实施，并非 label 枚举。未更改产品评审范围或任何权限。

- 新增 `text/markdown`（原实际值）和领域标签对照，以独立已存在实际 SQLite/M14 一人私有文档 fixture 验原 terminal、drain、自验PASS和唯一通知。首跑使用普通 Node ABI 不匹配（8失败、非业务），原报告保留。随后按项目 Electron ABI 146 跑同原判据：2 红均为原通知 0/预期1、6绿（含五停止保护）；原 red 未改变预期。
- [精确差异](exact-delta.patch)：仅去掉收口门的非权威 label 硬编码；private-work-documents 专用 policy、单一当前owner/plan、无项目路径、非 implementation、无 integration、独立审核/延期门、原真实 terminal/drain/PASS/canContinue、不重发、不自动判交付等一律不变。无新增工具/供应商/项目权限。
- [四文件关联回归](green/vitest.json) 277 pass／0 fail／1 条条件 skip（278 total），8 单人正负均绿；[两层 TypeScript 检查](types/) exit0。原 [2 项真实红](red-actual/vitest.json) 保留，局部 fixture 不冒实际供应商/交付。
- [旧 build 失败](build-first-failed/output.txt)：隔离 HOME 未指定系统已安装固定 Rust，实际 rustup 未选择，未产包；源哈希不变。按原锁使用已有 Rust 1.92.0 工具链、原私有缓存、cargo offline、无安装/发布重建，实际 build exit0 + SQLite、PTY、voiceBridge、fileBroker、officeRenderer、fileWatcher 六 smoke 通过。
- 现行新包 [真实哈希](build/packaged-hashes.json)，原 host 更新为 `7e1665ea8ec9167b7c027da65e5cb0a66e17af8c7b022036c3db5e0b9c0c9050`；DEV44 旧资格不可直接代用。343个 staged/工作区/冻结/实际构建源逐项完全一致：[源清单](DEV47-source-manifest.json)、[覆盖归档](DEV47-source-overlay.tar.gz)、[构建源复核](build/postbuild-source-check.json)。仍是私有 macOS/arm64 0.1.7 试验包，不装日常应用、不发布。

下一步按原 DEV45 的同物理 Work、原当前 V2、原已 validated 候选和原负责人，通过真实新 host 当前资格后走正常预检/受理及现有业务交付 gate；不得重做前面已证问答/需求/准备、替换历史候选或将真实拒绝当作成功。A005/B022 仍部分。[归档清单](manifest.json)。
