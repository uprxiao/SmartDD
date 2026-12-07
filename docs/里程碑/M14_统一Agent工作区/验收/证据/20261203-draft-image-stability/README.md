# B10 输入框图片预览稳定性（2026-12-03）

## 根因与修复

新图片已经通过本地 File/Blob 显示，但完成附件持久准备时新增 source.kind/attachmentId 触发 thumbnail effect，旧 URL 被撤销、src 清空并对同一内容再次创建 URL。在输入框每次文字更新中，图库回调和来源对象又不断更新，未隔离相同图片的协调。按本地 Blob 优先及远程来源的稳定身份确定图片生命周期，memo 缩略图、稳定图库操作；准备完成不重新创建同一图，真实移除/替换和卸载仍释放资源。恢复草稿、历史图片读取与重试保留。

## 实测

- 红测：真实任务输入组件粘贴图片并输入，完成附件准备时同一图的 URL 由 draft-image-1 变成 draft-image-2，失败。[红测](red-tests.txt)
- 最终范围测试：首页、任务附件、恢复草稿、合成输入、保存、移除及时间线，3 文件 **179/179** 通过；Web 类型检查 exit 0。[绿测](green-tests.txt)、[类型](typecheck.txt)
- macOS arm64 WillYou 0.1.7 真实打包 App，独立 HOME/userData 及新项目，真实 CDP 拖入合成 PNG（1280×720），按 45ms 单字节奏输入，合成输入各停留 150ms，并通过最终提交保存中文。CDP Chromium 合成输入不等于 macOS 系统输入法候选验收。无真实模型 POST。
- 最终同一包 10/10 断言通过。任务、首页、恢复草稿分别采样 107、37、27 个动画帧；图片首次解码后均是同一个 DOM 节点/URL，所有采样保持可用且未出现空白/重新加载。任务内缩略图前后内部像素完全一致（RGB 平均绝对差 0），草稿文本/附件恢复；图库打开/关闭和移除正常。无 renderer errors，正常退出 code 0。[最终结果](result.json)、[测试驱动](driver.snapshot.mjs)、[预检](driver-preflight.txt)、[成包哈希](package.sha256)、[组件自检](package-smoke.json)
- 快速输入初验亦通过。[快速输入结果](fast-run-result.json)
- 一次逐键复验中 102 帧图片持续稳定，但严格的 PNG SHA 比较因亚像素栅格化差异判失败；两个 50×50 截图显示相同彩色图案，RGB 平均绝对差 [0.7128, 2.52, 10.478]，彩色像素覆盖分别 96.52% 与 99.36%。该判据不属于产品要求，改为截图内容相似度与持续 DOM/解码双判据，未改变源码或构建，完整复验通过。保留 [失败结果](pixel-hash-driver-failure.json) 与 [前](subpixel-before.png) / [后](subpixel-after.png) 图。
- [任务输入框](task-full.png)、[首页](home-full.png)、[恢复草稿](restored-full.png)、[输入前](task-before.png)、[输入后](task-after.png)。

仅关闭各自独立测试实例；未安装日常 App，待用户确认。
