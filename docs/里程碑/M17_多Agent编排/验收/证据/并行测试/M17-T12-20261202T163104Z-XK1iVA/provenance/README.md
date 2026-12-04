# R10 九候选关联的公共 Git 源版本独立溯源：真实阻塞与本地复核

## 结论（不允许将阻塞写成通过）

**两项公开 upstream 独立验证均未通过/阻塞。** 已按真实本地元数据的明确公开地址和准确 commit 各发起一次不带认证的隔离只读 Git fetch；两项均在 90 秒有界超时内没有接收到可接受对象或有效响应。原始 Git stdout/stderr 均为空，标记 timeout exit 124，不能推断仓库不存在、私有、对该 commit 的拒绝、DNS 原因或许可变化。无 auth retry、替代地址、不同 ref 或推断。PStack 上游 v0.15.36 / commit 仅本地安装镜像 metadata 声明；Matt 仅本地 Git pinned 事实，不冒称独立 upstream 下载证明。

## 真实地址、目标、失败和现场

| 来源 | 来自现有本地证据的准确公共地址／目标 | 实际独立公共读取 |
|---|---|---|
| PStack | 安装 CODEX_INSTALLATION.json 的 repository = https://github.com/backnotprop/pstack，declared commit 25abb38559ddbabec563646224d09eff9a250eca，declared upstream_version 0.15.36。metadata SHA 与 R9 一致，安装镜像无 .git。 | exact SHA fetch timeout 90.005 秒，exit 124，stdout/stderr 空；FETCH_HEAD 0 bytes、refs empty、loose objects 0/pack 0，无法解析请求 commit；阻塞。 |
| Matt | 仅读取已知 local repo 的 remote.origin.url 字段，匹配准确公开 allowlist https://github.com/mattpocock/skills.git（无私有配置输出）；目标 fe3b143d813e0d9f0b22531e4e4c5f239745d643。 | exact SHA fetch timeout 90.004 秒，exit 124，stdout/stderr 空；FETCH_HEAD 0 bytes、refs empty、loose objects 0/pack 0，无法解析请求 commit；阻塞。 |

执行的是独立 bare repo、空 template、隔离 HOME/XDG、Python 显式全新 env（等效 env -i），只启用 HTTPS、系统/全局 Git config 禁用、credential.helper 清空、terminal prompt 与 askpass 禁用、跳转禁用；Git fetch --no-tags --depth=1 --filter=blob:none origin <exact SHA>。无 checkout、clone 拓展 refs、模型、Skill 指令/脚本、安装、外部写或日常账户。未获取 GitHub 用户凭据、未输出任意其他 remote 字段/配置。每来源只一次网络尝试；attempt-001 的脚本 exit 0 仅表示已成功记录双失败收据，不能计为公共验证成功；两业务目标的 exit 124 原样保留。

attempt-001/*-commands.json 的实际完整 argv、cwd、timeout、退出、stdout/stderr；fetch-summary.json 两来源业务失败收据；verify-001/002/*-blocked-local-commands.json 是 timeout 后真实空库事实，不是 GitHub 返回内容。未收到 public commit/tree/blob 对象，因此公共文件/许可/NOTICE 比对不可执行，任何本地哈希匹配都不是独立上游确认。

## 不依赖外部网络的有限补证

以 R9 静态审计的实际 selected/reference-only 包清单为唯一范围，核对冻结 R0.3/T0.12/A0.11/round9 文档 SHA、R9 result SHA 及源文件与许可；未重新引入其他候选。17 个包原始文件共 48，加两来源根 LICENSE，共 50 条有路径/真实 byte 数/SHA256/本地计算 canonical Git blob SHA1 的文件事实。逐文件与 R9 哈希一致、精确目录文件集合/常规文件边界核对、祖先 license/notice/copying/copyright 命名检查同原结果，源只读前后稳定。

- Matt：八个九候选来源包 18 文件 + 六个 R9 非入选实际名称引用包 24 文件 + 根 LICENSE（共 43）。在本地 pinned commit 实际读取 commit object 并验证 canonical SHA1；实际 git ls-tree/git cat-file blob 对 43 项本地 pinned SHA 对上 worktree SHA256 和 canonical blob SHA1；所有明确包目录的文件集合匹配本地 commit。**仅本地 pinned Git 对象链；不提升为外部独立溯源。**
- PStack：create-verification-skill 四文件 + R9 明确名称引用 tdd/maintain-verification-skill 各一文件 + 根 LICENSE（共 7）。实际安装镜像文件 SHA 与 R9 配对、计算 local canonical Git blob SHA1；镜像无本地 .git，不能证明同名/相似/修改文件对应声明 upstream commit 或 tag。
- 只记录实际本地 LICENSE/NOTICE 链清单和哈希。公开源未收到，不能判断上游有无额外 LICENSE/NOTICE、缺失/更名/修改路径，也不能推断许可范围或最终分发授权。R9 MIT 文本事实仍有效但法律保证与分发审核未完成。

verify-002/result.json 为权威机读结果：每来源 publicCommitVerified:false、publicFileComparisonExecuted:false、status:blocked-public-fetch、fetchExit:124；本地文件表和 Matt pinned 对象链明确分开。两次本地 verifier 同源独立复核，JSON 逐字节一致；没有第二次网络访问。另用完全合成私有 Git object/tree/commit + 两文件的匹配/不匹配案例验证 verifier 的对象/byte 对比机制，零网络、清理合成对象。此 selfcheck 不是 PStack/Matt public provenance 证据。最终脚本只在真正公共 commit 对象可证明后才读取其明确范围 tree；如缺选中 blob，可一次精确请求已有 tree 指向的 OID；这一公共成功路径此轮**未执行**，未在真实网络验证。

## 重放与清理

- replay-local.sh <SmartDD repo> <冻结输入目录> 仅以已保存的失败收据和本地源复核；不重复公共请求，回放 privateFetchRuntimeAvailable:false 明确没有再次观察空库，比较其他本地 facts。实际 offline replay 已通过（replay-local-stdout/exit）。public_fetch.py 保留实际一次网络尝试的完整隔离/超时实现和命令；未来若另获授权才可在新私有目录执行，当前不重发。
- cleanup.json：实际私有 bare repos/HOME/template 已删除、0 接受公共对象、没有残留本轮 Git/helper 进程、合成自检及离线回放临时根清理；首次清理 grep 对自身 shell 文本出现假阳性，未进行删除，核实际进程 executable 及 PID 后修正。该诊断保留，未发生额外 remote 请求。
- 只归档元数据/哈希/命令回执/自编审计工具，不复制第三方 Skill 文本、安装源或用户数据；冻结 HEAD 和输入哈希见清单。无正式生产变更、原生加载或模型消费。应将独立 upstream 证据继续记为阻塞/待外部可验证来源，不因本轮本地再复核抹掉限制，未授权选型/正式内置。
