# M17 P0.8 最终合成原型独立浏览器复验（2026-12-03）

- 旧证据与窄屏失败事实保留在 `/tmp/m17-p08-review.fJyUzw`；本目录使用主 Agent 最新统一预检摘要及待处理计数改动后的基线重新执行。
- 环境：feature/0.1.8、独立 Vite 5197、隔离 headless Chromium 页面、合成内存数据；仅 P 层，非真实 App/生产回执。
- 原 10 个独立场景全部通过、零 pageerror（当前批次唯一场景数10，不与旧批次累计），每组前后相关8源 SHA 一致，整个10组同一基线；详见 `results-extended.json`、`results-extended.txt`、`tests-extended.cjs`、`ext-*.png`。
- 首屏缺陷复验：`preview-first-screen.cjs` 沿用之前真实操作，新增要求摘要完整位于视口且中心不被遮挡。1440×900 深色、980×720 浅色均通过；摘要 y212.52–281.81，没有遮挡；底部操作按钮分别 y851.86–888 与 y671.86–708，可达可点击；目标、项目及知悉前置完成后真正点击生成合成准备凭证成功。详见 `first-screen-results.json`、`first-screen.txt` 及四张首屏截图，源哈希前后相同。
- 原型资源已清理，未修改共享文件。
