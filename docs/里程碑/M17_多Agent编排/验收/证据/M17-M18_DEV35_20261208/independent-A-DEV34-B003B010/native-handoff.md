# 真实原生 select 精确操作接回约定

本次 exact App 路径 native 工具返回 cgWindowNotFound，未发原生输入并停止依赖链。以下是驱动已有的原始接口，不是现在另行请求进行输入。未来仅在协调者和用户既有精准授权、桌面再独占、目标绑定已核的**独立新场景**中使用；不能以另一工具绕本次失败。

- 后台 CDP 只从已实际获焦的控件借真实Tab/Shift+Tab移动到确切select，再读回 activeElement。只尝试一次相邻ArrowDown/Up，不用JS focus、value、dispatchEvent，不盲目重复。若未提交，保留原前后实际结果，不计系统层。
- 驱动在 output 中写 native-NN-ready.json、打印 NATIVE_READY，停止普通页面输入，关闭 focus emulation。当前实际 PID、pidStart、exe、HOME/userData、CDP targetId/url、实际矩形、before options和exact label/value均在该文件。限时90秒，必须先精确核对原实例身份。
- 本轮独占许可下才用既有获准、能精确PID和真实窗口的native/AX工具；只提升本轮原PID，不抢日常。原真实前台稳定至少3秒、每次输入前核焦点、仅实际发现的原控件/新菜单实际唯一选项可操作；不以 Page.bringToFront 或后台键冒系统输入。任何工具拒绝/失焦/菜单未知立即停止。
- 实际选择后写 native-NN-operator.json（mode600）并附原生回执SHA。字段：schema:1，runId，sequence，pid，pidStart（真实重核），exactControlLabel，actualSelectedLabel（实际观察），stableForegroundMs（≥3000实测），observedExactPid:true，focusLoss:false，toolDenied:false，actualControlReference，actualMenuItemReference，observedAt，nativeReceiptSha256。驱动还独立核真实 DOM value 与实际 option label准确已提交。原回执缺失或与目标不符不能通过。
- 无可验证窗口、权限/工具拒绝、焦点丢失时写 native-NN-stop，保留原native错误，严禁DOM/store赋值、业务RPC、重复抢焦点、伪造可见回执或发送收费请求。
