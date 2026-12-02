# 2026-12-02 B04：聊天 Mermaid 缩放与全屏预览

基线 `28bdb77774678999c40cedfcf4ee1d31d341e0f3`，分支 `feature/0.1.7-bugfix`。macOS 26.6.1 arm64、WillYou 0.1.7、Electron 42.11.14。生产／原型源码及原型测试的清单 `source.sha256`（本地证据根）SHA-256 为 `79f10aa80b1ef895ee30579d64a907091ca8444303d79ab45c06c3f4fb39c3ad`。首次和最终实际 App 使用同一个包：app.asar SHA-256 `e6a346ac8d219e41aedda59d7a07fd8e356f1e8bbe6537bced7460cf322002ae`。

## 真实 App 结果

独立 HOME／CLI HOME／userData、普通合成项目，真实 Codex 0.171.0 连接确定性本机 Responses；实际侧边浏览器导航到本机测试网页。后台 CDP 绑定私有 PID／包／路径，副屏 1440×900，未使用日常 App 与真实账号。新图标／百分比复位／Esc／×／鼠标拖动全部在真实界面触发；DOM 几何、持久消息及原生 WebContents 只读核对。27/27 断言通过，1 次本机模型响应，测试 App 退出 code 0，无 renderer exception／模型夹具错误。

| 验收项 | 实际结果 |
| --- | --- |
| 纵向／横向图表 | 聊天默认适宽，大图限高、可双轴局部滚动；＋／−改变实际图宽高，点击百分比恢复适宽，第二张图的缩放不影响第一张。 |
| 全屏／细节 | 弹层覆盖整个应用窗口的可用区域；长图同时适应宽高并完整显示。放大后实际鼠标拖动产生视区滚动；可重置适合窗口。 |
| 原生网页 | 同一 WebContents ID 2：打开前 native 位于 shell 上方、可见；打开后移到 shell 下方且不可见；关闭恢复原 ID、可见性、前台位置和原尺寸。 |
| 流式过程 | Esc 关闭弹层，但该轮仍 busy。再次打开后手动缩放，期间收到终态及 Markdown DOM 更新，弹层保持打开，比例和 SVG Blob URL 不变；关闭后入口焦点和原聊天缩放保留。 |
| 深浅主题／历史 | 浅色实时图和深色历史图均支持全屏、整图适应，使用现有隔离 Mermaid 渲染。 |

截图：[聊天控件](01-inline-light.png)、[全屏自动适应](02-fullscreen-light-fit.png)、[放大拖动](03-fullscreen-light-zoom.png)、[横向图](04-wide-fullscreen.png)、[深色全屏](05-fullscreen-dark.png)。

[实际机器结果](result.json)（SHA-256 `9152ea742bd2ea4b467a0bfd4f5b4035361c1f7b1a27f645ace81fa96df999cb`），[冻结驱动](driver.snapshot.mjs)（SHA-256 `35d4e9e664cc1fc7f4b7a02bbe3e2c01377d84bdf38f7ad20ed60d8699cdb974`）。驱动运行前 `node --check` 和 CDP 表达式预检已通过；动态表达式由真实调用验证。驱动中的环境路径是本次证据身份。

## 范围测试

- 先在旧实现执行 4 条新增用户行为红测，均因不存在对应缩放／全屏按钮失败；实现后集中复验通过。
- Agent Task 组件、文件图表调用、计划任务回复显示和浏览器 native overlay 相关前端范围：14 文件，261 项通过，0 失败、0 跳过。新增测试覆盖独立缩放、比例随宽度变化、原生停放 lease、Markdown portal 换位、关闭恢复、不可用图表、卸载时取消及 Blob 释放。
- 独立冻结原型：M14 35、M9 297、Parity 5、M13 57，共 394 项通过。新增模型用例覆盖有效 viewBox、不同 fit、放大上限及极长图。原型 M9 首次复制夹具少了既有未改相对依赖；从固定 HEAD 补齐、保留第一轮失败与哈希后全部通过。
- `pnpm test:prepare`、`pnpm typecheck`、`pnpm package` 通过；包内 SQLite、PTY、voice、files、Office、watcher 自检通过。
- 首轮实包测试停在侧边浏览器地址栏：截图显示 URL 已正确录入，但旧驱动的 Enter 缺激活文本，未触发表单提交；复用仓库内 `press` 驱动，验证实际焦点并带 CR，使用同一包复验通过。未改变产品判据或装包。
- 不代表全量单测、其他平台或系统全屏／触控专项；全屏预览仅为应用窗口内弹层。

原始本地证据：`/private/tmp/willyou-mermaid-zoom-20261202-PM5scS/`。包括 `prepare.log`、`red.log`、`first-green.log`、`scope.log`、`qa-prototype/final-results.tsv` 及前后日志／哈希、`typecheck.log`、`package.log`、`real-app.log`、`real-app2.log`、`app-run-nr1USn`（首轮失败）及 `app-run-BDucKC`（通过）。不保存私有测试数据库或日常任务数据。

## 装机核对

2026-12-02 用户明确同意替换。旧应用已停止，未强制终止；旧包备份到 `/Users/liubu/Downloads/WillYou-旧版备份-0.1.7-20261202-163635.app`，app.asar SHA-256 为 `9ba828c6a12b85fc640d97566383d1cddec77d0a090f1d5476402d1ae5238ffe`。新包安装到 `/Applications/WillYou.app`，app.asar SHA-256 与实包验收完全一致，正常启动且 macOS 报告启动完成。保持 0.1.7，不推送、不合并、不打 tag；本地证据见 `install.log`。
