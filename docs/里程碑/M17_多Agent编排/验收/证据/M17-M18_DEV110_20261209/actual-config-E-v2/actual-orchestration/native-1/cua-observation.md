# 原生下拉前置停止（DEV110 E2）

唯一准确隔离 App PID4595、同原 WebContents/renderer URL、两合成 Profile 和当前 V1 页面真实读取均有回执。原生回调请求切换到明确的合成 B 选项；实际 BaseWindow 已可见但 `focused=false`，未取得 3s 连续前台证据。对该冻结 App 的完整准确路径调用 CUA `getApp` 只读核对（未发按钮或键盘），工具实际返回 **Computer Use server error -10005: cgWindowNotFound**。因此不假定是原下拉窗口、不用其它工具替代、不继续队列、不向未知窗口输入。写入 stop，原 App 正常退出0。原生选择、模型搜索/新目标和档位保存 V2、真实历史选取均未执行。独立只读后验 V1 保持，原业务表不变。不是批准或真实上游模型可用性证据。
