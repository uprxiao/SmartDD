# DEV14a 独立 E/S 补验：B017 严格 V1→V2、B004 原生前置

冻结 manifest ce20b5f9bcf574b0d79464450e96c65971c7bfcf9e7846c3fe788a179f56acf4（271+19逐路径核），app.asar b93e1de1cd0ba0cfb09e092a9199b48a83309ec61ef0a8155bd64b677249563a。新独立物理 HOME/data、真实后台CDP与准确PID+native-ready交接；无日常App、账号、外网/模型、公共源码/Git/账改动。

## B017 — 严格原合同对应E 2/2真实通过，建议闭合新候选

- 实际生产服务准备 V1模板、独立项目Team、A确切源V1，A本地SOP及具体另成员B。A f829c27f-6b35-47d0-8b83-23ea79f0a8c1；B ce59c331-f6e8-4777-a8d6-03551e8a11db。实际UI新建A已明确保存的私有记忆 4ca47337-b98d-4676-ba66-354ca3999642，revision aab7fe91-f13c-4c48-b802-b175365c0796。
- 真模板编辑SOP并保存 V2（V1 rev 3aee105b-90cf-47e0-b040-639c68929ad0，V2 rev 232fe700-80a7-4965-ac74-233e6ca0c798）；A仍源V1/gap1、原本地SOP、实际指针和原B关系。
- 真实成员详情显示来源V1/落后1版；实际点击预览 V1→V2，打开实际SOP差异，两个DOM pre精确显示local/target原内容。实际取消后原SOP字段、实例版本/源版/gap/A→B、两条旧版本及记忆完全不变。
- 实际重开预览仅勾SOP一项并明确确认覆盖：A同一ID且项目Team/B关系不变，新实例V3 rev 74ca795c-1a2b-4707-9f95-c8f8ce5dee52，固定准确模板V2 rev、gap0；其它配置、B成员原件、原两历史和私人记忆不变，模板V2深比较相等不写回。
- 真实原生下拉选择实例旧V2，对应准确原revision，实际只读SOP仍本地原件，无保存按钮、历史不变；实际Task/Run/turn/admission等均0。不声称native模型资格。
- 先前DEV13相对V2→V4证据保留，本轮严格前置独立重验；结合既有U/I核当前冻结版本。证据 B017-strict/result.json 及差异、取消、更新、实际旧历史、私有记忆截图。
- 原PID95310正常退出0/null，renderer error0；quit期间main上下文先关闭但原独立ChildProcess实际0，保真实时序。

## B004 — 默认头像实包正确，真实原生操作部分，整例未完成

- preflight.json中三实际图片 PNG48×48/JPEG56×56/WebP64×64和非图改名.png，Pillow本地独立解码/原字节SHA证据；不冒充系统选取或Appnative-image decoder。
- 真UI复制“头像实例 B004”，默认文字“头”和原色 #167d68；真实颜色控件弹出 RGB(22,125,104)字段、切换HSL格式、实际Hue increment后Escape关闭，实际颜色仍原值。没有提交新色，故显式色变更未通过。
- 真UI保存模板V1、重新打开及真实项目团队头像“头”同rgb(22,125,104)通过。模板96be147a-6802-4bf8-b5e4-a7e032b451fd，rev fd8560bc-0b95-4da2-b5ab-c82ccaf18003；项目成员6ae75fe0-4d9a-4597-92b1-e108a81cda69。
- PNG真实原生file button打开 NSOpenPanel，实际GoToWindow原生路径字段实际填为本次独占样本目录且显示正确目录建议。原100s门限到，原 App 正常退出，在最后Return前未提交真实文件；input.files始终[]、没有产生PNG版本。JPG/WebP/非图未执行。不绕原生选择器，不访问默认目录其他文件内容或以DOM/RPC填充。
- 状态 E/S 部分；样本、默认头像真实绿，但显式变色、三合法原生文件实际解码保存重开、非图拒绝及完整S剩余。本轮CUA最后报App不active后未重新getApp，无意外启动。原PID23218正常0/null、renderer error0。
- 原驱动一次literal表达式预检转义红，未启动任何测试；保留原件，修正驱动表达式后两预检0失败。真实等待超时和正常退出原件均保留。B015本轮未追加双窗口/故障注入，不碰真实盘。

### 已实证的原生 chooser 路线及定向建议（具体尚未完成）
1. 仅在驱动明确 native-ready、原准确PID仍生存且包身份吻合时，用 cua.getApp(完整bundle路径)，初次 Raise 专属窗口，失焦不抢回。读真实AX“上传图片（PNG/JPG/WebP）”按钮并点击。
2. 实证出现 Window:"Open"/sheet ID:open-panel，真实 pressKey('super+shift+g') 出现 GoToWindow sheet/实际text field ID:PathTextField。
3. click+CmdA+paste 原生sheet未改变字段；使用工具支持实际AX字段的 setValue(实际字段index, '/private/tmp/willyou-bot-development.g3HVpS/DEV14a-E-C/avatar-inputs') 真字段和值/候选完整目录确实变化。最后Return前原App100s到期退出。已证目录路线到此；完整文件路径一次GoTo、Return后的实际文件选择/Open尚未证。
4. 定向可给180–240s合理真实门限，单次有界CUA串联实际观察/点击：验证Open→CmdShiftG→新GoToWindow真实字段→setValue准确私有目录→新AX核路径→Return→新AX核目标文件行的实际名称/URL→点实际行和真实Open。只根据每步新观察取索引，不猜；关闭/拒绝保留原件。一次native调用实际曾耗20s。最后Open后仅原driver读取 input.files name/type/size、真实pixels/sha/保存/历史并由ack交接，不在可能退出后CUA再次getApp。实际色picker显示RGB/HSL字段；后续在真实可见色值字段明确合法设值并实际提交、点击外部关闭，核真实color值；不直接改HTML属性。未验证后续，不宣称通过。

两个实际App/PID已正常退出，私有TMP空，所有窗口交还。无真实账号、外部模型或日常App。
