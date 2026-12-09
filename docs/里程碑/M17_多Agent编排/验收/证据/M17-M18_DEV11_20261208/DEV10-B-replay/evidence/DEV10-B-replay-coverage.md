# DEV10 执行者B正式原红定向复验

完全相同冻结 manifest SHA 11c76ff8d040b683a76fdc780da870f2183dfd654543b978e88aae2679500251（256+19路径全验），14个DEV09原证据及12个原测试/fixture哈希保留。10批24个运行断言：21绿、3红、0跳过；1次旧私有store断言随生产明确重构适配后绿，2个新parser断言红来自同一实际根因。完整正式通过0。

| ID / 层级 | 真实现况 | 剩余 |
|---|---|---|
| B031 · U/I/E | **旧三按钮红已绿；原业务布局补层绿**；原未改测试收起群标题栏实际三控件均有，最大/还原可见。原 expanded 界面测试在旧私有 panelsFor(project).drawer 断言红，生产此数据迁到 botGroupDrawerFor；原 UI 已有 drawer，按新真实公开store只改测试取值后同原扩展流程绿：一套header/max+restore/收起复开/原project drawer、零Task/Run。 | 实际E两尺寸浅深视觉/真实末浏览器标签/PTY未证；不计正式通过。 |
| B033 · I/E | **旧缺点击入口红绿；实际原件点击精确文件层绿**；原 BotGroupWorkspace 确认 Markdown file link 实际变成可操作控件。新增真实 DocumentMarkdown点击→注册真 BotDocumentLinks RPC→真实 FileService/roots/native broker→实际 FileWorkspaceStore+SQLite标签，确认P1、P2、普通task launch snapshot三根同名docs/spec.md SHA各异且准确根；关闭再原链接点击重开，无新Work/Task/Run。实际群消息同源重开、历史需求明确拒关联可变活文件。原 ready child worktree metadata FileService 三根测试2/2。 | 不把独立工作树file layer读绿当已从真实child handoff打开；当前DEV10新Markdown普通方括号解析回归会导致部分真实文档崩空白（见B039）；真实App/原生文件浏览器系统E/S未证。 |
| B035 · I/E/S | **旧链接入口红绿；无owner明确阻塞，task路由层绿**；原 BotGroupWorkspace 显示可点击合法本地链接。实际点击草案无owner host拒并show明确待接线，browser RPC 0，不造Task/Run；已实际登记task-origin link route由真host准确 taskId+url，真实 BrowserWorkspaceStore 请求该owner并开browser panel；归档该原 task 再点击拒，不重用旧页，无额外Task/Run；无根/无task browser按钮仍禁。 | browser create transport为明确synthetic route receipt，没有实际浏览器页/owner DOM/title，未外网；实际两个不同真实Task page ref及S未跑；合法链接不例外补owner。新常规Markdown parser回归待处理。 |
| B039 · U/I/E | **原完整链仍红（新增parser根因），新增确切故障卡绿**；同旧真实四轮FAIL g.quality SQL事件与需要你/共四次；现 Overview实际 fault RPC明确affectedNode+原binding+连续4轮/首次三返工/原收据、任务列表仍可达已绿。原不改测试继续点击第4次TaskAttemptDetail崩空白：actual `botDocumentLinks` md.parse未给env读取references。独立实际生成handoff与普通文本[已确认项]均复现，保留业务红原件。 | 不能以Overview绿替代原完整判据；需DEV11修parser后原同测试+正常括号最小复验，真实App模型及负责人反馈/自动调度E仍待。 |
| B058 · I/E | **原漏整套coverage业务红实测绿**；相同旧候选没有任何QA case/coverage，现 rejected required-coverage-input、无WorkRun；原完整官方结构负例及正确链绿。增两个候选：已有case但QA未等product cover→required-coverage-order拒，implementation author替写case→independent-case-author拒。正确 cases V1独立FAIL→原QA V2 product PASS，设计/实现当前门及真正actual-test证据分账，旧原件留存。 | 全部角色实际模型/原生自主调度/真实Git与真实payload未证：明确合成authority；E未完成。 |
| B073 · U/I/E/S | **原漏整套coverage业务红实测绿**；同B058单测试覆盖多个ID，不重复计：原缺cases+product coverage直接拒，已有cases需要真实cover排序、独立author, 原正确QA/产品coverage/实现/测试当版关系及旧FAIL→V2复审真实service完整绿。 | 新旧实际业务原型流程自主角色链、真实实际测试回执/系统未证，不夸真实native完整验收。 |
| B069 · I/E | **原report PASS且target FAIL下游错误reserve 红实测绿**；旧原计划当独立design gate FAIL与report node PASS、下游仅实际引用report，当前方法仍拒 `reserve implementation`（前置实际产物或质量门待核：design-review），无派发；正确同时依赖原design target+report完整链及实际独立spec同任设计/实现独立判据绿；必要主架绑定/双维/错角色/目标负例按旧验收。 | 真实主架亲自实验/真实独立架构阅资料/实际native及E未核。 |

- B057/B067/B075/B076/B077/B078 对应完整正确官种链及各负例、OFF/ON/strict全部真实旧断言绿；B032/036原文件及布局复验绿。
- 保留 B039 完整操作无法通过和最小正常Markdown parser红。未修本冻结源或更换原业务预期。
- B071/B080由协调者在DEV11另行定向复验。
- 所有10批均退出，无runner超时，临时私有fixture目录0，真实本地broker释放，未触实际App/model/账户/网络；全部证据路径、原始执行源、旧/新SHA见同目录JSON。
