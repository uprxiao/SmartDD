# I372 A77 官方准备链重新绑定

I366 的验收逻辑与界面动作逐字保留，运行目录和日志标识改到本轮独立根。双项目夹具由本轮重新生成。原 I366 的结果、签名记录和运行现场不参与本轮启动。

离线验证锁定 UI371 21 项冻结清单，SHA256 为 2981b32839b5b0182828442f5e74012d5672477ca224b5a76d787bd610a2044d。检查了源文件及旧目录、越界目录和不适用包指纹的拒绝路径。A77 最终制品目录仍为 /private/tmp/willyou-preparation-candidate-build.uwwo3quq。封存时该目录还没有 package-verification.json。

在协调者提供 A77 最终签名包的实际清单 SHA 后运行校验。真正启动留给协调者的唯一 UI 时段。

```sh
cd /private/tmp/willyou-official-preparation-refreeze.zsbos6up
node owner-a77-group.mjs --offline
node replay-refreeze.mjs
node owner-a77-group.mjs --verify-package <实际包清单SHA256>
node owner-a77-group.mjs --live
```

包校验同时核最终制品、20 项打包 Main、Renderer 入口、原生检测、深签、全部适用 UI371 生产源。live 读取本目录由 verify-package 写入的校验回执，再检查一次同一绑定。若确认官方同行本次不能参与，首次启动可用 `--live --pm-only`，保留独立 B020、真实 PM 准备与原 L 汇总，并明确同行原验收仍缺。

B020 的普通问答、独立 W1/W2、自动聚焦与切换作为独立段保存。A002/B021 保留同原 W1 的未确认负责人澄清、实际 PM/同行准备会话、双向专业补问答复、当前原稿接力、L 当版待确认稿、独立 W2 取消和零正式研发。F1/C1 跨证需要按原合同核对。

独立重放使用已经封存的 UI371 红输入形状、实际新旧生产代码片段和本机内存 SQLite。旧分支在原返工后留下 accepted 的旧结果通知。新分支只在同一通知已证明从未发行时退队，并保留原请求和历史。9 项禁止退队对照包含已准入、预算、真实发行授权、已派发、绑定存在、验收事实缺失、错误来源、未知通知、后续绑定回滚。原已完成通知与同键重放保持。此重放不替代 A77 实包及正式原生验收。
