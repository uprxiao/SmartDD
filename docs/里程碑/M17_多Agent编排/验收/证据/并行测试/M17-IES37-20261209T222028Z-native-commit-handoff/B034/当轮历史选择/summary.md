# B034 · UI36 历史 V1 选版复验

当前包 ASAR `3b41576f1c4a326678e2688a817cb12d57ef8993b38b2e804e8218373bb31df7`，main `3f68d6d689676c3fd4ec511ebec41ff8ecf20bf01041566325b35353c894195d`。同物理资料按原 U/I、V2 正向、对象库拒绝和恢复回执再次预检。历史 V1 原提交 `af989c8f673c0db3dba449a31be5afab16f1a2eb` 与文件 SHA `e77e67b9e57cc90f416e602c0b9538db9ce296ceb3ea2f4d3b37fea29cefa422` 未变。 [闭库预检](preflight.json)

- 首次 session 28065 实际将焦点带到准确历史选择器。监视器误用 BrowserWindow，找不到实际 BaseWindow 容器，输入保护停止，无原生动作。PID 70952 正常退出，52812 释放。 [首轮原始结果](首轮.json)
- session 30834 改用实际 BaseWindow、唯一 Shell WebContentsView、准确 CDP 目标和物理窗口身份。真实准备状态显示当前 V2，历史 V1 option `331b72ce-340e-46aa-b28b-6507d5478695`、标签「V1 · 9273eaea1a47 历史」、可交互控件及 exact Work 均核。CUA 定位确切隔离包报 `-10005 cgWindowNotFound`，应用清单没有该精确包路径，未发原生输入。原有界守卫到期正常退出，PID 71750、52971 释放，原 Git、受保护业务表和请求计数保持。 [实际准备](native-ready.json) · [工具诊断](native-tool-observation.json) · [次轮原始结果](result.json)
- 隔离 tiny Electron session 55012 提前止于目标发现。通用调试驱动查找 `/out/renderer/index.html` 或显式 `ELECTRON_RENDERER_URL`，本轮 tiny `page.html` 未提供后者。零 UI 输入，`keyDown/End` 没有获得资格或业务结果。驱动退出后精确探针进程为空。 [观察器失败](独立探针.json) · [独立释放核对](lease-release.json)

原 B034 已通过的 DEV22 真历史证据保留。UI36 本轮没有获取新的 V1 界面通过，先前 UI36 V2、对象库拒绝和恢复证据继续有效。 [此前 UI36 回归](../../../M17-UI36-20261209T220035Z-67b549-method-version-author-evidence/README.md#新版隔离包)
