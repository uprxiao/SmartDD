# 2026-12-02 B07：执行器历史交接重复回填及原生上下文恢复

基线 `3cb284d4a`，分支 `feature/0.1.7-bugfix`，参考本地 T3 Code `31d95f850b`。本批保留此前 B05/B06 暂存修复，未修改版本号或推送。源码及受影响测试见 [source.sha256](source.sha256)。

## 现场根因和修订

实际故障任务在多个 Codex/Claude 原生会话间切换后，五次 Claude 交接累计 1,263,194 B，约 84% 为命令执行相关数据。最后两次没有切换，均约 253 KiB；83／55 条新增覆盖全部来自先前预算遗漏。原实现每轮检查全任务历史，只排除目标已有与成功传递的修订；未使用 accepted omission／through_seq 解释旧遗漏。界面还把 20 项预览列表长度误作总数。先前发生的普通 Bedrock 400 无法确定具体远端校验字段；后续原生自动 compaction 失败有明确记录。不把普通 400 自动归为上下文超限。

修订采用目标 binding 的已评估 item/revision、动态原生预算、整条历史选择、任务范围内只读分段读取，以及独立历史追加回执。保留原始消息、旧 native binding 和当前输入；未知投递或明确压缩失败只在允许安全替换时建立新 native binding。完整规则见[技术方案 §5](../../../技研/技术方案.md)。

## 后端及界面回归

- [旧版红测](red-baseline.txt)：8 条新增场景中 5 条稳定失败，3 条边界通过。
- 最终隔离范围 8 个测试文件：**455 通过，5 条既有 opt-in 跳过，0 失败**。其中 switching 47 条覆盖既有规则、新旧遗漏修订、A→B→A→B、分支首轮、回执、容量恢复、活动任务／目标保护、原文读取范围和历史遗漏总数；另外验证已授权 host tool 合同及组件显示。见 [final-tests.txt](final-tests.txt)。
- 第一次最终范围在独立副本发现旧 `.map(previewItem)` 把数组 index 作为预览上限，导致按条目读取时总数仍丢失。[失败记录](preview-red.txt)；改显式回调后 [单条回归通过](preview-green.txt)，并完整复验。
- 打包初试的官方 LibreOffice 签名校验在沙箱中错误失败，[日志](sandbox-signature-failure.txt)；正常系统权限核验原资源签名有效，未修改资源锁。打包与主目录首次范围测试重叠导致原生 sqlite 正重编、binding 缺失，[记录](native-rebuild-race.txt)；后续使用独立完整依赖的测试副本，不与构建共享 sqlite。
- 首包实 App 启动及三轮 Codex 通过；切换控件定位因 profileLabel 增加登录工具和供应商文字，精确旧 aria 名不匹配，未发送 Claude。旧 App 正常退出 code 0，保留 [原失败记录](first-driver-failure.json) 与 [截图](first-driver-failure.png)。依据实际控件修正驱动并重新预检；因预览生产修订重新构建最终包，不复用首包的验收结果。

- 第二个实包（`fe9338818ef0810bccc57f49b97f0070581da5fc92f55cd7271996eb630ab6d7`）7 个核心真实回合全通过：首次 Claude 1,819 B，7 delivered / 2 omissions；两次普通 Claude 无新增交接，原 native ID 相同；Codex 返回 2,003 B，9 delivered，0 omissions，原 native ID 相同。附加真实 `wy_history` 调用却收到 bridge INVALID_INPUT。见[核心通过与附加失败的原件](initial-core-pass-history-broker-failure.json)。真实目录已公布该工具，私有 broker 的旧名称正则未准入；不是模型或输出解析问题。[认证通道红测](broker-red.txt)确认。改为同一宿主操作显式注册枚举，目录类型和 broker 共同引用，保持注册以外的 wy_ 和未认证调用拒绝，不改 M13 冻结 runtime。
- 原型 M14 范围 37 通过，0 失败，更新展开交接说明的正文语义；未更改页面布局。[原型测试](prototype-tests.txt)。
- 最终宿主通道与启动器范围（正常 macOS 权限、独立 Unix socket）：3 文件 165 项通过，1 条既有 opt-in 跳过，0 失败（含与主范围重复的 delegation 测试，不与 455 简单相加）。[精确认证用例绿测](broker-focused-green.txt)、[扩展回归](broker-expanded-tests.txt)。类型检查通过。此前沙箱内单条认证试跑因不能创建本机 Unix socket 未启动测试，真实红绿均在正常权限下完成。

## 最终实包

macOS arm64，WillYou 0.1.7；app.asar SHA-256 `68a32942052fe3cdec4080e70e62818737b4f1a8e3554c3f737b051642dadd54`；包内 sqlite、pty、voice、file broker、office renderer、file watcher 自检全部通过。[包核验](package.sha256)；[包自检](package-component-smoke.json)。

用同包独立 HOME 和 userData、真实 UI 后台 CDP Input、真实本机 Codex 0.171.0 与 Claude Code 2.1.334、仅合成 loopback 模型请求。最终 7 个主流程回合再次全部通过，核对实际 wire、持久条目和原生 ID；[实际记录](final-app-core-result.json)：

| 实际操作 | 交接 | 核对 |
|---|---|---|
| Codex 三轮（两条超预算长历史、一个关键事实） | 0 | 原生会话复用，原文完整保存 |
| 首次切 Claude | 1,819 B，7 送达／2 遗漏 | 关键事实在真实模型请求中；UI 显示 2 项未交接；[截图](04-b1.png) |
| 同 Claude 连续两轮 | 两轮 0 新交接 | 同原生 ID、此前遗漏不重放；[第二轮](05-b2.png)、[第三轮](06-b3.png) |
| 切回 Codex | 2,003 B，9 送达／0 遗漏 | 仅新的 Claude 历史，恢复原 Codex native ID；[截图](07-a4.png) |

最终 core driver 的额外读取已进入实际工具并获得完成回执；夹具旧 parser 没处理 Codex 输出中的 `Wall time ... Output:\n` 包装，导致本机模拟请求误报 HTTP400。未归咎产品：从同次保存实际原生输出独立解析，首段4096字节与私有 SQLite 原文完全一致、revision正确、next=4096、原文156698 B、原生工具条目 completed；[原件独立核验](history-first-segment-verified.json)。用同一包和隔离数据进行专项分页补验。

同一最终包再次启动原隔离数据，仅经真实 UI 提交新的只读历史请求，14 项专项断言全部通过：实际原生 MCP 返回 offset 0→4096、4096→8192 两段，各4096 UTF-8 bytes，与只读 SQLite 原文精确相等、revision 和 next 相符，两个工具条目 completed，最终回答可见，原生绑定未改变且无新交接。实包核心与专项进程正常退出 code 0、无渲染异常。见[专项实际结果](history-read-result.json)、[界面](history-read-passed.png)、[专项驱动](driver-history-final.snapshot.mjs)。七核心共147项断言，专项14项；计数不是用户可见缺陷数。真实模型服务为受控本机合成夹具，不使用实际 Bedrock / Model Hub 密钥、不承诺消除独立供应商400错误。

用户确认本轮只打包不替换，日常 App 和真实任务均未退出、未写入测试数据；包保留于 `release/mac-arm64/WillYou.app`。

测试日志文本保留内容并清理行尾空白；实际驱动快照保持执行时原始字节（其中个别尾随空格属于取证原件，不改写脚本哈希）。

### 后续安装记录（2026-12-02 21:29）

用户后续明确授权替换日常 App。核验旧版未运行，无须强制退出；旧包 SHA-256 `e6a346ac8d219e41aedda59d7a07fd8e356f1e8bbe6537bced7460cf322002ae` 已备份至 Downloads 下的 `WillYou-旧版备份-0.1.7-20261202-212937.app`。用 ditto 安装同一通过验收的包，`/Applications/WillYou.app` 的 app.asar SHA-256 与最终验收包一致（`68a32942052fe3cdec4080e70e62818737b4f1a8e3554c3f737b051642dadd54`），并实际启动新进程；未改版本号、未迁移或清理用户数据。
