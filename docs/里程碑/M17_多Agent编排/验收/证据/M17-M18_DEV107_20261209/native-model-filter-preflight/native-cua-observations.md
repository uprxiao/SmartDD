# 实际原生模型筛选（DEV107）

测试者仅在 [准确的隔离 App](native-ready.json) 上，以独立 BaseWindow 的稳定真实前台 + [owner/target 核对](native-focus.json) 为前置。Cua getApp 使用私有 DEV106 冻结包的完整路径；返回的 AX HTML URL 明确位于同一私有 WillYou.app/Contents/Resources/app.asar/out/renderer/index.html。初始 AX「模型筛选」弹出按钮索引 26、值「全部模型」。点击该真实按钮，原生菜单显示全部模型和 4 个推荐型号，准确的 claude-opus-5-5 菜单项索引 218。真实点击该菜单项后，新 AX 代次中「模型筛选」值为 claude-opus-5-5，列表只剩「独立架构师」，不是 DOM、store 或 RPC 模拟选择。工具未拒绝、没有使用不同应用/未知窗口或系统权限旁路。

[实际 receipt](native-receipt.json) 交回同原已绑定 driver；同原 driver 在焦点未丢失的保护下再读控件实际值及真实过滤后列表，[实际结果与退出](actual/result.json)。该轮无账户、供应商或模型调用，也没有改写任何模板或项目数据。只证明本次独立 App 的原生选择路径，不代表实际模型 offering、能力/原生资格或任何整条业务用例通过。
