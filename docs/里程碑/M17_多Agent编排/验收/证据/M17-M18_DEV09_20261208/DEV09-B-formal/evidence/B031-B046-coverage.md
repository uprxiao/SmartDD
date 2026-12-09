# DEV09 执行者 B · B031–B046 逐正式ID执行结果

**本组不计整条正式通过**。冻结 manifest SHA-256 4eeb7417f706609cc114ca895e749b1bdd46c6b9391f5e7ebc802f254e39cae2；合同SHA为 505f0e5a95e8c3010c90f2f0c31d52fc68a270e01fde23eaa604783f5b9bb671。9批原始执行累计 104 个测试运行（95绿、9红，0跳过；5为首次私有驱动前置/选择器失败，均保留并仅定向修复夹具后复验），最终各独立断言95绿/4确认业务红；原7项复验单独9/9，基础回归69/69。无真实App、系统、外部网络和真实模型。

| ID / 层 | 本层状态、实际判据 | 缺口／其他层 |
|---|---|---|
| B031 · U/I/E | **U/I部分 · 真实业务红**；实际 Workspace 群 titlebar 收栏仅2按钮（右栏/底部终端），少最大化/还原，原测试FAIL；展开 Actual AgentWorkspacePanels 只有一个portal header、最大/还原/inert main、drawer的选中项目根路由/收复开保持状态均绿。 | 缺三按钮；未跑真实App的两尺寸浅深、真实浏览器末标签与实际运行不中断。 |
| B032 · U/I/E | **U/I部分 · 已执行断言绿**；原 task 与群共用实际 WorkspaceTree、FileService/FileSourceResolver/SQLite及私有真实普通文件 broker；同根嵌套长名，实际展开/选择同条目、row/ARIA levels/icons/class/style匹配、两个正确 scope root lease，SHA一致。两文件初次红源自夹具未创建恢复根，原断言修前置后绿。 | 真实浅深两尺寸计算样式像素/截图、悬停/键盘/筛选/长名滚动、拖放/右键/标签实际交互未验，jsdom不能等同E。 |
| B033 · I/E | **I部分 · 真实业务红**；真实已确认稿含 project docs/spec.md 链接，仅 plain Markdown pre、无可点击入口；单独真实文件层两项目P1/P2+独立工作树同名内容3不同SHA，精确 root/source lease，关闭/重开读原，不增 Task/Run。 | 不能把文件层绿当从确认稿链接打开；原群消息/另一Work点击和实际标签路由缺，E未证。 |
| B034 · U/I/E | **U/I部分 · 已执行断言绿**；同 artifact真实 V1/V2 不同不可变物理封存SHA/文本，旧FAIL、STALE；真实renderer精确selector、历史无编辑输入。私有V1原file暂缺 exact 拒绝、不退V2，恢复后仍可读；错WorkRun/摘要拒绝。 | 实际存储每版本不同独立文件，未证真实原生同路径Diff/附件/撤权lease、编辑/保存真实键和真实App。 |
| B035 · I/E/S | **I部分 · 真实缺口/阻塞**；实际预受理 draft 的合法本地fixture URL纯Markdown无可点击入口；未接触网络、未假造Task/Run。实际 project-only browser不可用（无可证Task owner）。 | 合同允许无owner时明确阻塞待评审，但不可算通过，当前缺链接路由/具体原件归属；没有两个实际Task浏览器、URL/title/DOM及错/失效page ref与系统实测。 |
| B036 · I/E/S | **I部分 · 已执行断言绿**；实际群标题栏 drawer route选项目根、右栏收复开保留、无根禁用/无phantom Work/Task/Run；同冻结R33/R06真实共享写队列/普通owner与已登记手动终端（合成身份）阻塞、独立根不误锁。 | terminal surface明确stub，未启动PTY/PID、实际pwd/快捷键、真实活动Bot和手动系统终端冲突、系统焦点均留E/S。 |
| B037 · U/I/E | **U/I部分 · 已执行断言绿**；实际冻结 A→B/B→C review配置；V1作者artifact和验证真实gate WAITING、禁止下游；B唯一独立复核，同目标未收尾PASS仍WAITING、收尾才放行exact下游；无递归C，真实UI显示B/精确目标/报告/收据。 | native/模型/证据为合成权威；自动派B真实scheduler、独立模型会话和真实交付E未证。 |
| B038 · U/I/E | **U/I部分 · 已执行断言绿**；实际V1与合成明确FAIL及原独立receipt/finding；reserveReattempt同原作者Task/新turn/新键、真实不同V2封存字节；独立B同原Task复验PASS，旧V1独立记录仍FAIL/STALE，selector精确历史，唯一当前V2 downstream。 | 真实业务模型缺陷/自动调度、已消费旧下游过期/重核实际自动流程及真实App未证。 |
| B039 · U/I/E | **U/I部分 · 真实业务红**；4不同实际artifact SHA/版本、4独立B FAIL，同原A/B Task四round；实际count1/2/3/4，仅三返工，唯一第四SQL execution-fault-review-limit、needs-user、禁第五/下游；用户UI能进需要你、任务4次但无明确执行故障/三次自动返工/四轮明确失败原因，原测试FAIL。 | 缺负责人明确反馈/故障原因；实际自动四轮、普通继续/有限处置/真实队列时序和E。 |
| B040 · U/I/E | **U/I部分 · 已执行断言绿，结果UI仍缺**；真BLOCKED gate区别FAIL，显示明确目标/证据；同目标获权safe复验PASS，FAIL计0，既有FAIL不能改BLOCKED（frozen baseline）；结果原键 unknown不能消耗，未知原turn不能重发。相同输入已结束临时失败最多一次、异输入/第二次/无权拒绝；独立四轮FAIL×3→PASS计数归零、下游仅当前放行。 | 真实测试环境/权限/上游预算与故障classification及无重复作用证明、实际auto retry未证；当前UI不消费结果详情，服务unknown不当结果特定UI绿，E/model待。 |
| B041 · U/I/E | **U/I部分 · 已执行断言绿**；实际三受理Work W1/W2/W3同稳定 A仅一槽，W2/W3保原队列、无部分预算；A2同模板同项目独立准备，A3同模板跨项目独立受理均获槽；改名revision不重置。真实成员页原准入/占用/排队原因，normal waiting不在需要你。 | A2未证正式运行；所有native/ACL权威合成，真实PID并行、模型/模板执行revision变化、不自动换人及完整UI调整入口/E未验证。 |
| B042 · U/I/E | **U/I部分 · 已执行断言绿**；A W1资格拒绝未核drain，明确合成私有drain可释放；实际FIFO W2/W3，W3不能插队、W2获；目标W3真实工作control取消+合成safe closure，只有W3队列取消，另W2、A2/A3保持。真实成员页按scope显示。 | 释放未发行资格而非真实A已提交待审进程；B拒审后W1返工自动排原FIFO及实际native取消/调度未跑。 |
| B043 · U/I/E | **U/I部分 · 已执行断言绿**；真受理W1预算预留/发出/unknown原usage计数，不记零不重发；合成quote40微单位显示estimate。独立另成员的W3准备获资格。真实UI要求调整理由，真实RPC明确将W1上限1→2，原unknown键/operation不消失，未向其他Work提额。 | 实际provider上级额度、真实账单、部分成果和needs-user明确范围/增额/停止全流程未跑；独立成员实际准备不是完整已运行Work，真实E。 |
| B044 · U/I/E | **U/I部分 · 已执行断言绿**；冻结实际native qualification A011 不能核硬金额时预检blocked、无WorkRun/plan node；新实际admission硬额未证无操作无Run；真实受理W1 unknown usage/owner原键持有，不重发；真实UI未知不记零、明确硬限需可信证明及显式调额不消未知。 | 配置/供应商 authority 合成或缺失，实际 provider费用/上级预算/native结果和真实App预检全过程未验证。 |
| B045 · I/E/S | **I部分 · 已执行断言绿**；实际两代host service同私有SQLite恢复三个受理Work awaiting-continue、保持原请求/Task/turn及队列顺序；目标W2获明确合成授权继续成功，不能释放他unknown owner或重发原键。冻结真实控制pause/continue/cancel测试绿。 | 没有真实App正常退出/实际重开/调度周期、完成项不重开及普通独立O1实际运行；本轮runner退出不是业务S。 |
| B046 · I/E/S | **I部分 · 已执行断言绿**；已开始原native binding/Run/turn以明确合成row建立；实际新host epoch recovery把旧owner置unknown，原消息/已受理W2/W3 FIFO sequence/ID保留；拒绝unknown未核继续、不发旧键；另W2获继续仍不能抢unknown。baseline精确safe queue/drain后同原键不重发。 | 未真正 crash App/系统、无实际owner组排空/真实binding续新受控输入，C先推进及review已受理正常执行未完整证明，E/S仍待。 |

## 原红保留与资源
- B031 收起群标题栏缺最大化/还原；B033 确认稿文件链接没有可操作入口；B035草案本地链接纯文本且 project-only browser owner 未证（明确阻塞/功能缺口）；B039四轮失败实际DB已执行故障而群未显示原因。
- 驱动红：new-layout 原两文件测试未建私有 recovery root；new-quality 原两Link测试遗漏建队模板/目录参数，另一误选重复heading。只修各私有夹具，原断言保持在 layout-file-driver-fix 与 quality-ui-driver-fix；真正红均未改或盲重跑。
- 9批所有 runner exit 已收取，无超时。独立临时 fixture 目录0；数据库afterEach关闭，未启动日常 App、PTY、模型或网络服务。ps全局进程检查被默认 sandbox拒绝，未扩大权限；不声称能观测其他进程。
- 每ID正式原步骤/可判预期、证据哈希、原始stdout/测试源hash/结果，以及同冻结基线相关 test title均在 B031-B046-coverage.json；仅协调者归公共权威账。
