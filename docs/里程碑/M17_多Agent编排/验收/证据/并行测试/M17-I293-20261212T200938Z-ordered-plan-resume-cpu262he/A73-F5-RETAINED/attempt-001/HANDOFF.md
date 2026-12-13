# I293 · M17-A021 与 M17-A037 原 Work 冷开续接

当前冻结基线为 A73。版本清单 SHA256 `6fda9af724cfb6143978ce9516816419de337ffa135a63d5d0602db3f75405e0`，ASAR `4607e2466f178383c06b4db4f5ccbda9080f1b133f627256b67b8786de34ea00`。本轮已离线核定原 Work `b1fabd5a-f59d-4bc7-8fe0-b36e3f521f1b`、原确认 `e40c6098-fce5-406a-8cd4-89d55b11fb3c`、原负责人准备 Task `7072c24c-5c24-462e-b0bb-75bd646d56e4`、首稿 `a3d52a4f-c98e-4d99-96b9-978af6d8d94c` 和旧终态 turn。旧正式 Run、业务尝试、委派、自动审核均为 0。

## 启动与续接

由持有唯一 UI 时段的协调者运行。旧用例的独立 App 本地库由原 App 的正常退出、准确 PID/出生、两个监听关闭、无边车和不可变读取绑定。此次从实际同一个库、项目、团队、确认稿与原负责人 Task 冷开。测试过程记录和临时环境在新私有目录。

```sh
node /private/tmp/willyou-ordered-plan-resume.cpu262he/owner-a73-resume.mjs --offline
node /private/tmp/willyou-ordered-plan-resume.cpu262he/owner-a73-resume.mjs --resume
```

- `--offline` 只检查原闭库、签名包指纹、精确原项目 Git / 脏文件、冷开边界和真实 CDP 表达式。只允许 `retained.mjs` 的精确已停原数据库例外。私有输出路径拒绝旧根、旧库、相对越界及别名指向。前一轮 DB 的已验原 SHA256 为 `e3c84385bc27c098a5b0050bc6e33dce942c2b8b69a008702c6b785ca1395d54`，实际 dev/inode 为 16777234 / 123125802。
- `--resume` 严格验签，冷开之后确认新 PID 仍只匹配同一个隔离数据实体。先核产品当前 reader/author status 各自返回原准确请求和证据摘要，并复核冻结 host 合同；任一角色失效时保留 `current-product-role-visibility.json` 并停于零业务输入。脚本没有资格验证调用、资格注册、账号读取或缓存伪造路径。
- 实际打开同一个原确认 Work，通过正常「回复当前工作」分别输入准确的无序写冲突修订、第二个边界负例和合法有序计划。第一个真实首稿的三个结构诊断完整保留，不能将其当作无序写冲突。新的回复 ID、turn ID、原 Task、冻结作者、当前确认及各稿独立留证。等待同一新真实 turn 终态和原发放的 admission released，期间保存所有中间修订，不因第一份中间拒绝中断；25 分钟为三段计划共用绝对上限，实际 Work/原生条目活动续延有界空闲时间。
- 合法计划必须保留 A/独审 B/首次专属集成/C/独审 D/最终专属集成。A、C 只写同一个授权路径，并有真实同版核准依赖。原程序的合法断言、真实界面预检/确认和双作者/独审/双专属 Git 集成下游实证无削弱。对账保留原项目 HEAD、index、三类脏文件、模式及 inode。A037 独立 F2 判据仍按原用例核适用，F1 的另一执行器文证同样独立。
- 一轮只发一次每种回复。出现失败、未知结果或超时按私有 `evidence` 保存的输入前键、实际回执、原稿和最后截图继续定位。原 ChildProcess 正常退出须确认没有真工作在途。若停止保护触发，交协调者核当前原实例；不换键、不从陈旧快照重新执行整轮。实际开始后原数据库会有新的正式业务历史，旧 SHA 校验器因此只供首轮开始时使用。

## 离线复验证据

冻结 A73 的生产 Zod 对原 SQLite 里的实际 `original_json` 重现 `stages.0` 多键、两个作者 `policyRef` 为 null 的三项原诊断。仅在内存去掉多键、设有效 policyRef、填准确计划继承与缘由后，原两票仍无序且落到 `write-overlap / entries.1.access.paths`。旧样本两个没有独立复核的 `member-review-required` 仍按实际记录。第二个被构造的离线对照只拒绝 `entries.0.access.paths.0.path`。合法有序对照走原正式六节点形状且零诊断。离线材料不进入真实 Work。

7 项 Vitest、生产冻结迁移上的查询、CDP 字面与动态预检、旧新根守卫和多稿终态/活动时间窗均通过。一版离线驱动因局部变量误引用报错，原文件原样保留，已修正并实测复验。没有开启 App、模型、业务监听或用户数据，没有修改仓库和原闭库。

```sh
cd /private/tmp/willyou-ordered-plan-resume.cpu262he
/usr/bin/env -i PATH=/usr/bin:/bin:/opt/homebrew/bin LANG=en_US.UTF-8 HOME="$PWD/home" TMPDIR="$PWD/tmp" XDG_CACHE_HOME="$PWD/cache" /opt/homebrew/bin/node node_modules/vitest/vitest.mjs run --config vitest.config.ts --maxWorkers=1 --no-file-parallelism --cache false
node /private/tmp/willyou-review-runtime-bundle.g46zw5o3/source/scripts/lib/check-cdp-expressions.mjs owner-a73-resume.mjs /private/tmp/willyou-a73-shared-path.l6ymtr50/observe-a021.mjs
```
