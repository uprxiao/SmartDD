# DEV106 · M17 正式 Git 候选提交的冻结范围、真实前置及返工继承
2026-12-09，feature/0.1.8，HEAD e62c1a7f1。依据 M17 R02/R06/R19/R29、T2.0 §5.5–5.6、A2.0 A021/A027/A038/A040/A043 原验收合同；M17 优先。没有新增需求、原型界面或 Native 权限。

## 原实际缺口和正式实现
- 现行生产 `BotArtifactService` 已接 `M14GitInputAuthority.verifyCandidate`，但旧代码无 Git 前置时提前返回，且非集成实现可以没有该核验器。因此合法的独立本机普通候选必须额外证明其真实改动属于冻结的当前输出范围。独立正常合成 Git 工作树的实际原基线 3/4，唯一红为只读候选核验预期不属于该正常合同应拒、实际未拒（没有对不匹配候选调用发布、没有运行原生程序/越权操作）。
- 现在所有实现候选均在正式提交登记入口强制核验原写入合同，包括首票、原登记独立工作副本、精确真实 base/HEAD/祖先、完整 Git tree 差异。初票的真实前置须已在原领取基线内；明确集成前可领取原未合并的准确源，真正提交时各准确源须实际是候选祖先，且全部改动在集成自身明确范围。非实现、普通 M14 路径及原收据幂等不改。
- 字面范围沿用原计划 schema（精确相等、目录斜杠分段、`.` 为已经请求的项目根；只有 write 请求能覆盖写入），Git 只读 metadata，完整 NUL/UTF-8 路径、无 rename 合并（两端都检查）、不运行外部 diff/textconv 或跟随外部取得数据，无法证明完整即不登记。实际受权仍是另一条 host/driver/OS 合同；请求范围本身不授予任何权限。
- 普通同工作树返工可能有新版的已核真实前置，不能把它们全部当作该成员新增改动或凭祖先关系豁免。新实现以原 base 和现行实际封存源、当前源自己的冻结写范围和源 diff、最大输入与真实共同历史、实际 tree 项比较，只有与确定前置完全一致的继承才可保留。若批准来源为其后继的祖先，还须该具体路径 tree entry 一致（存在/缺失、mode/object 等真实树项）；不相容/不明即保留原状态，不推导权限或替用户解决冲突。每次检查内对不可变提交对的差异/祖先精确缓存；30 秒仅为该范围读取逻辑的前后边界退出，不是完整 submit/SQLite 锁或外部校验的硬期限。
- 这是最终净树差异及所核前置谱系的提交必要条件，不代表全部中间历史提交/临时改动、原生文件操作/项目 ACL、真实作者写入、实际软件自测、独立 QA 或完整集成运行。生产真实软件 Native 资格与权限前置仍保持未通过；不开放写入/命令执行能力，也不把旧已封存记录重写为本轮通过。

## 原红、独立复验和当前源码
- 同一独立测试 SHA256 `27e2d15ff6c71bba71b9ecb0c77893c7e91b3ed6a5ce40108cf3e2dd14c8b65b`：DEV104 原基线 3/4 → v2 4/4 → v3 4/4；正常精确文件、目录内容、真实后票及显式两源合并正控齐全，原仅只读的不匹配候选 v3 明确拒绝；独立核同 170 张表与真实 Git HEAD/tree/index/refs 收据前后不变、不匹配候选0 artifact。各四新私有 DB 原SHA/物理身份及四次关闭无sidecar、worker终态已独立核；无 App、真实原生模型、外部请求、真实个人资料。基线、v2、v3 分开完整保存。
- 主初定向 8绿1红（新测试误传函数而非原 lead actor 对象；node 类型同因红，非产品），修正夹具 v2、v3 定向各9/9。v3扩真实本地 Git 三票/两级原worktree返工，正常批准修订→前置V2→中票当前真实封存→后票同worktree保留两级精确当前树项、自身范围输出与原旧版本；实际 scope/依赖及原 A043明确集成正控仍绿。既有 B034 历史和 A021 的实际提交夹具只补真实核验器装配，不改变原路径。
- v2/最终 v3 分别相关27个文件、780 passed / 3 skipped；最终 node/web 类型检查退出0。独立静态复核 v2 发现来源与后继具体项仍需相等，v3 精确修正且正控通过；静态审核不是执行证据。
- 当前 4 自有路径、377源文件及已批准资产；源清单 `362ae174a2ea9638aff308944203a73dfb281c97c7761d071e8c0ab478c5c9b0`（v3 候选文件逐字一致）；原型无业务变化。M17 A027仍阻塞、相关其它仍部分，0 条整例新增。

## 独立可追溯证据
- [原基线闭证](independent/baseline-red/evidence/independent-closed-baseline.json) → [v2闭证](independent/v2-green/evidence/independent-closed-v2-green.json) → [v3闭证](independent/v3-final/evidence/independent-closed-v3-green.json)，[v3实际原测试](independent/v3-final/source/src/main/core/bots/dev106-git-candidate-scope.test.ts)。
- [最终定向真实报告](regression/v3-focused.json)，[相关回归](regression/v3-related.json)，[源最终清单](source/DEV106-source-manifest.json)，[原4路径精确暂存](source/DEV106-stage-source.json)。

## 实际冻结测试包与 renderer 连续性核验
- 原授权私有打包流程完整，原 LibreOffice 供应商验签及 17610 项锁定资源复验、macOS arm64 6项 native smoke 均成功。实际 `DEV106-release/mac-arm64/WillYou.app`（未安装日常App、未发布/启动验收App），ASAR `11be45ba772c3acf8b1e175ce1f18317618bd1d12e5c28a395ef3709b9446439`，main `a3e79f8407e5245c062066bb05c305054c5966235007ed7e6c0ef19fe5fed85f`；377源与暂存及包源逐SHA完整匹配，23个main/preload文件中仅main变更，native helper旧SHA连续。
- 原验证器假设 renderer raw bytes不变，实际失败留档。原共用 schema 出口重命名与同对象alias使 renderer及其Vite依赖哈希连锁变化，不是页面行为改变。首次辅助提取器错误去除过宽文件名后缀产生歧义未形成有效结论，原脚本保留、不冒作证；改按具体原包与确切新包完整实际文件清单逐字核。最终实际全部733个renderer文件，725逐字相同，8个（含7个重命名JS及HTML）仅对应29次确切编译依赖文件名引用与原共享schema对象同义alias两处变化；对旧实际字节仅应用这些明确变更即可与新包逐字完全一致，无其它残差。保留原包和原红，不改生产或重新构建来凑 hash。不是实际UI E验收。
- [实包哈希与原生smoke](build/packaged-hashes.json)、[原签名/打包](build/output.txt)、[原验证器红](build/verifier-first-red/verify-package.txt)、[全renderer精确连续性核对](build/renderer-continuity.json)。
