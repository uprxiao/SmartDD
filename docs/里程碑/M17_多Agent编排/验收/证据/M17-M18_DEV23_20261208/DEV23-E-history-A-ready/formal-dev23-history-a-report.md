# DEV23 A 组实际历史预检界面复验

- 原私有物理库 `/private/tmp/willyou-bot-development.g3HVpS/DEV23-E-history-A-ready/userData`，DB inode 430964706；DEV22→DEV23 仅两 Renderer 路径变化，源清单 295+19 全核。
- **9/9 实际 E 局部判据通过**：首次实际页面5绿，后继真实原生历史选择4绿；本组不是4条正式用例整项通过数。
- 原DEV22真实产品红2：已受理原B没有核验历史、C两个原记录无选择控件；正常exit0。首沙箱uptime EPERM、首Node18 WebSocket启动错误、DEV23首次后台原生下拉不提交4红全部保留，原生精确菜单复验无业务动作重发。
- 新包 `d587aa3bf03ab6878c0a52af8ea5c5e27dca108fd089b11fc6cf283e2fdc8d3b`，实际可见包/可追溯source/原生hash核验。

## 实际按钮与旧记录
- A原 prepared 在真实界面点击撤回：同 original key `e32826d0-6005-492e-ab45-9c8d90380a88`，原prepare `778a61c5-8d14-4017-a9e3-d5ed0c12bec4`，实际 withdrawn receipt `7fa6d863-df6b-45b8-871d-3d451bdec16f`，0Run。
- A真实点击最新原拒绝重预检：新 key `0bc6312d-a053-45b2-a971-7242cd07b3ba`，原 `previousRejectedReceiptId` 准确；实际生产拒绝 `preflight-blocked` 并显示具体原因，无真实原生资格，不创建 Run。
- B原已受理实际历史准确显示唯一受理 receipt 及原Run；实际旧拒绝/当前菜单切换，历史无accept/withdraw/新预检；B仍是明确受控前置，不冒真实发布。
- C两原拒绝、D旧拒+当前 prepared、A旧撤回+新拒绝：全部实际 native 旧/当前各自选择，完整实际原ID/回执/状态，旧项不能新发。D同原键查询两次一致、fixture实际不同键拒且0行。D不是伪造的丢IPC响应。
- P2真实导航另一合法项目/团队/Work无P1历史，原key错来源只读拒，无新行。
- 实际正常重开同一物理DB，无UI pending键；4个Work原历史都可查。8次 native AX 菜单动作同PID26335，唯一Raise，真实标签与原selector value一致。

## 未证合同
- A014：生产真实受准 B 的完整接受→撤回/竞争实际E尚缺；A016：真正丢回执未知、真实修复资格后的正向受理尚缺；A017：实际撤权和完整 native S尚缺；B023：真实独立Skill/Team drift与原回执丢失全序列尚缺。保留原文逐层，不因局部E绿冒整例。

## 资源与后置数据库
所有本轮正确绑定的4个App正常exit0、signal null、rendererErrors0。原精确PID后置无剩余；同物理数据库无WAL/SHM后只读检查：WorkRun=1仅原B、自有历史Task/Runs各5，活动=0、未结束turn=0、尝试=0、委派=0、secret=0，原prep 7→8恰一次真实新预检。公共源码/账及日常App不动，UI已明确释放。
完整原件与哈希见 JSON 和 whitelist。
