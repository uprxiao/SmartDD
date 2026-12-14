# A102、A059 原生资格重试与宿主观察窗口

同一 Work 的真实资格记录显示，A102 的 Codex 429 首次原生重试约在 366 秒，A059 的模型容量重试约在 331 秒，旧宿主均约在 245 秒停止观察，原生线程随后实际中断。 [A102 原回执](../M17-IE471-20261213T174615Z-a102-original-review-history/a102-real-feature-relabel/attempt-030/result.json) · [A059 原回执](../M17-IE486-20261214T080959Z-a059-single-work-window/a059-original-three-states/attempt-001/result.json)

固定版 Codex 0.173.0 使用合成本机 Responses 输入实际产生 HTTP 429 与服务容量两种原生通知。两种通知都包含原线程、回合与重试标志，协议没有重试延迟字段。宿主仅在同一线程、同一回合收到结构化流断开重试后继续观察，最长 665 秒，其他情况仍按 245 秒判定。宿主只发起一次原回合，超出上限保持原请求待核。

定向 127 项单元及集成断言全部通过，类型检查通过。原 A102、A059 资格请求仍待核。同一 Work 的实际 QA 整体判定、真实三态中断恢复与队列续接仍待补齐，本批原正式用例通过数增量为零。

[原生通知与定向测试](codex-native-error/attempt-001/result.json) · [隔离进程与本机服务收尾](codex-native-error/attempt-001/cleanup.json)

新测试包重编 Electron 主进程，沿用并逐字节核对 R486 签包的渲染与原生资源，再按测试包签名验证。标准原生冒烟六项通过。新包在独立 HOME 和数据库启动后正常退出，SQLite 校验通过，未发生模型调用。默认沙箱对父包和新包均拒绝 LibreOffice 签名要求，隔离环境的标准复验通过。

[新包与六项冒烟](codex-native-error/attempt-002/result.json) · [真实 App 退出与闭库](codex-native-error/attempt-002/cleanup.json)

补测固定版 Codex 的同回合恢复。合成本机服务首个响应为 429，约一秒后收到 Codex 自行发出的第二次传输请求并返回成功。原线程、回合及最终完成通知一致，宿主只创建一个回合，隔离进程正常退出。耗时较长时的宿主等待上限由定向测试覆盖。 [同回合完成证据](codex-native-error/attempt-003/result.json)

扩大回归首轮保留 11 项失败。隔离环境允许本机监听后，两个传输服务文件通过。执行器余下 4 项复现于旧测试夹具提前激活，已用 GitHub 当前提交中等待就绪回执的夹具核对，七个受影响及补充文件共 128 项全通过。按相对文件路径合并同源结果，36 个文件共 698 项通过、17 项跳过、0 项失败。当前生产输入逐字节一致，这次补验只同步测试文件。 [扩大回归与复验口径](codex-native-error/attempt-004/result.json)
