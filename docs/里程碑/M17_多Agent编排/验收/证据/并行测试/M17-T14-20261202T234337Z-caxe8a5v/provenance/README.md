# R11 Public provenance：两已知公开 commit 的独立对象证明

## 承接 R10 阻塞与严格授权

R10 在隔离 env 中没有继承当时现有网络 proxy，PStack 与 Matt 两次真实 exact SHA fetch 均超时，保留原始失败不覆盖。R11 追加明确授权后，查本机当前环境中现有 HTTP(S) proxy/http(s)_proxy 为合法、无嵌入认证的 loopback 传输配置，保持原 NO_PROXY/no_proxy，不修改网络配置或另觅代理、认证、重定向、备用来源。没有推断 R10 超时根因；此次只是新的具体可验证传输路径。

核 R11 冻结 R0.4/T0.14/A0.13/round10、R9 角色/依赖审计与 R10 原结果 SHA；项目 HEAD 0fb65a2cd972a753c5fe87bb8611605684d72bf7。只按已实际核出的两个公开 origin/exact commit 各一次 fresh fetch：
- PStack 本地安装 metadata 中准确 https://github.com/backnotprop/pstack，commit 25abb38559ddbabec563646224d09eff9a250eca。
- Matt 本地已知 Git remote.origin.url 精确公开 allowlist https://github.com/mattpocock/skills.git，commit fe3b143d813e0d9f0b22531e4e4c5f239745d643。

两次请求使用独立 bare repo、空 template、隔离 HOME/XDG，禁 system/global Git config、credential.helper=、askpass/terminal prompt、HTTPS only、http.followRedirects=false，无用户凭据、密钥、账户、外部写、checkout 或模型。首次 exact SHA blobless fetch 后，仅从实际取得 tree 挑选 R9 九候选/明确引用包与许可路径所属缺少 blob OID；每源码一次 bounded stdin blob read，未取其他 commit/ref 或 unrelated blob。这个后续 OID 请求是同一确切目标的缺失对象读取，不是失败重试。

## 实际公开对象结果

| 对象 | Matt | PStack |
|---|---|---|
| exact commit fetch | exit 0，1.309 秒 | exit 0，1.354 秒 |
| 实际 public commit（canonical SHA1 独立重算） | fe3b143d813e0d9f0b22531e4e4c5f239745d643 | 25abb38559ddbabec563646224d09eff9a250eca |
| commit 所绑定 root tree（canonical SHA1 独立重算） | 2bada6442aa71ae1a1b0435911df1eff8c58046d | eaa12bbbbc665e6f160fc5de99f6af0a70ce8c9a |
| bounded blob OID 请求 | 43 个精确缺少 blob，exit 0 | 7 个精确缺少 blob，exit 0 |
| 实际内容对应 | 18 入选候选文件 + 24 明确非入选引用文件 + LICENSE = **43/43** | 4 入选候选文件 + 2 明确非入选引用文件 + LICENSE = **7/7** |
| 公共包树 file set/path/type | 对所有 14 个限定包实际树集合逐项完全匹配，其他 type/缺少/新增路径=0 | 对所有 3 个限定包实际树集合逐项完全匹配，其他 type/缺少/新增路径=0 |
| 实际 blob SHA1/SHA256/mode | Git tree 绑定的 OID=本地计算 Git blob SHA1；实际 cat-file blob 字节 SHA256=R9/本地文件 SHA256；mode 一致 | 同样实际独立公开 blob 完整字节对应本地安装镜像；不是只比较声明 SHA 或名称 |
| 实际收到对象范围 | 1 commit、101 tree、43 blob；收到 blob 集合**确切等于限定需求**，无额外 blob/ref/tag | 1 commit、135 tree、7 blob；收到 blob 集合**确切等于限定需求**，无额外 blob/ref/tag |
| 根 LICENSE | public bytes SHA256 0e7ac423bf2c6e223b7c5b156f8cf72da49d748e56a1641402c31f22ad07dbb5，与 R9/local exact | public bytes SHA256 bc957ca6bee02792566a1a028d105e02e247c6e77cf057061674273da77b200e，与 R9/local exact |

共 50/50 真正公开 blob 的真实字节 SHA256、Git canonical OID、path/file-set/mode 均对应。额外在候选包目录及显式祖先路径查实际 LICENSE/NOTICE/COPYING/COPYRIGHT 命名 metadata，无额外上游许可/NOTICE 路径；两真实根 MIT LICENSE 的文本字节与 R9 证据相符。无缺失/更名/修改差异；**没有从源内容相似猜测来源**。只证明明确范围这 17 个包及两个根许可，不是整个源仓库的再分发审核。

## 已解决与仍未解决的边界

- **独立公开 commit provenance 对这 17 个范围包已补证**，不再以 PStack 安装 metadata 本身冒充独立上游。在 R9 已冻结的源文件上实际 Git public object read 获得一致内容；Matt 不再仅是本地 pinned。
- PStack 安装 metadata 声明 upstream_version 0.15.36；本轮只读 exact commit，本地标签、公开 tag、版本发布记录未另行查询（不额外取 ref），故不要把 version→commit 标签关系当作实证。镜像没有 .git 的事实仍成立，现有对象证明补的是明确源码对应。
- MIT 许可文本/哈希/NOTICE 路径只是事实，不是对所有外部动态依赖、商用/派生版权或最终分发权的法律保证。R9 的裸名字冲突、权限边界、九项候选选择和宿主实际官方适配合同仍需各自处理；不因独立来源证实就执行/自动安装 Skill。
- 无第三方 Skill 指令/脚本执行，无真实账号或模型消耗，无生产源码/安装源/日常数据改动。公开 repo 只在私有 bare objects 临时接收所需内容，归档仅 sanitized 命令 metadata、对象 OID、实际字节 SHA/长度、结构/模式与源证据。

## 证据及离线重核
- attempt-001 的真实 public fetch argv/exit/stdout/stderr、exact Fetch_HEAD、proxy 存在/无认证/loopback/继承变量名（绝不存值）。
- verify-001 的 actual per-path 公开树/实际 blob/hash SHA256、模式及本地匹配、bounded blob stdin OID 清单与回执。如果需要重新核验非秘密来源，使用这些已保存 metadata，不复发网络命令。
- verify-002 的同一实际已获得 object 只读复验（网络调用硬禁），与初轮全部事实一致，仅 acquisition receipt 的 boundedBlobRead 不同；object-integrity.json 真实 canonical commit/tree/对象类型和完整 blob 集合确认、无额外 refs。不得将“同一已取得对象再次核验”说成独立第二网络获取。
- verify-saved.py 从保留的 actual cat-file 命令字节摘要与每个 R9 本地文件重新关联核验；replay-offline.sh 实际已通过，不联系外部或再取模型。保留精确网络脚本用于审阅，但此轮不再执行；以后新公网上游验证需新明确范围。
- 实际 bare objects/user-home/template 清理，无残留本轮 Git/helper；只存 metadata，未留任何 upstream blob body。实际当前 proxy/credential 值及变体在内存对交付文件扫描通过，未打印或归档值；manifest 全部文件校验。不是正式 M17 验收或用户已选官方包。
