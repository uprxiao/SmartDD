from pathlib import Path
import hashlib,json,os,difflib,re,platform,collections
r=Path(__file__).resolve().parent;s=r/'source';f=r.parent/'DEV12-source'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
mf=json.loads((r/'source-manifest.json').read_text())
expected='9529061a006e57f43f3161f9b55f0b35de29ebad901d8103749aa1dad8049706'
assert sha(r/'source-manifest.json')==sha(r.parent/'DEV12-source-manifest.json')==expected
bad=[]
for item in [*mf['overlay'],*mf['approvedAssets']]:
 p=f/item['path']
 if not p.is_file() or sha(p)!=item['sha256']:bad.append(item['path'])
assert not bad,bad
def entries(base):
 out={}
 for d,dirs,files in os.walk(base,followlinks=False):
  dp=Path(d)
  for name in [*dirs,*files]:
   p=dp/name;rel=str(p.relative_to(base))
   if p.is_symlink():out[rel]={'symlink':os.readlink(p)}
   elif p.is_file():out[rel]={'sha256':sha(p)}
 return out
a,b=entries(f),entries(s);diff={p:{'frozen':a.get(p),'private':b.get(p)} for p in sorted(set(a)|set(b)) if a.get(p)!=b.get(p)}
assert set(diff)=={'src/main/core/bots/plan-service.test.ts','src/main/core/agent/delegation-service.test.ts'},diff
parts=[]
for p in diff:parts.extend(difflib.unified_diff((f/p).read_text().splitlines(keepends=True),(s/p).read_text().splitlines(keepends=True),fromfile='frozen/'+p,tofile='private/'+p))
(r/'private-test-only.patch').write_text(''.join(parts))
snapshots={
 'private-m14':{'src/main/core/agent/delegation-service.test.ts':'private-m14-fixture.ts'},
 'private-m14-diagnostic':{'src/main/core/agent/delegation-service.test.ts':'private-m14-diagnostic-fixture.ts'},
 'private-m14-fixed':{'src/main/core/agent/delegation-service.test.ts':'private-m14-fixed-fixture.ts'},
 'group-independent':{'src/main/core/bots/plan-service.test.ts':'group-initial-fixture.ts'},
 'lifecycle-independent':{'src/main/core/bots/plan-service.test.ts':'lifecycle-initial-fixture.ts'},
 'lifecycle-fixed-source':{'src/main/core/bots/plan-service.test.ts':'lifecycle-fixed-source-fixture.ts'},
 'ordinary-regression':{'src/main/core/agent/delegation-service.test.ts':'private-m14-fixed-fixture.ts'},
 'group-same-ms':{'src/main/core/bots/plan-service.test.ts':'group-same-ms-fixture.ts'},
}
classification={
 'current-local':'PASS_LOCAL_CURRENT_CASES',
 'private-m14':'FAIL_FIXTURE_TIMEOUT_ORIGINAL_RETAINED',
 'group-independent':'PASS_LOCAL_ACTUAL_HOST_CONTROLLED_NATIVE',
 'private-m14-diagnostic':'FAIL_FIXTURE_DIAGNOSTIC_LIVE_MUTABLE_TURN',
 'private-m14-fixed':'PASS_LOCAL_SAME_PRIVATE_M14_ASSERTIONS_FIXED_FIXTURE_ONLY',
 'lifecycle-independent':'FAIL_FIXTURE_SOURCE_FUNCTION_NOT_ACTOR',
 'lifecycle-fixed-source':'PASS_LOCAL_SAME_AUTHORITY_ASSERTIONS_FIXED_FIXTURE_ONLY',
 'ordinary-regression':'PASS_LOCAL_ORDINARY_M14_M16_REGRESSION',
 'm13-host-only':'BLOCKED_ENV_PRIVATE_UNIX_BROKER_BEFORE_TEST_BODY',
 'group-same-ms':'FAIL_PRODUCT_CROSS_LANE_FIFO_TIMESTAMP_TIE',
}
checks={};runs={}
for name,category in classification.items():
 d=r/name;command=json.loads((d/'command.json').read_text());result=json.loads((d/'result.json').read_text());check={}
 for path,expectedSig in command['fixtureSha256'].items():
  snap=r/snapshots[name][path] if path in snapshots.get(name,{}) else f/path
  actual=sha(snap);assert actual==expectedSig,(name,path,actual,expectedSig)
  check[path]={'sha256':actual,'verifiedInput':str(snap)}
 assert sha(d/'output.txt')==result['stdoutSha256'] and sha(d/'vitest.json')==result['vitestSha256']
 assert result['waited'] and not result['timeout']
 checks[name]=check
 runs[name]={'classification':category,'result':result,'evidence':{n:{'path':str(d/n),'sha256':sha(d/n)} for n in ['command.json','result.json','output.txt','vitest.json']},'fixtureInputs':check,
    'privateTmpRemnants':[str(x.relative_to(d/'tmp')) for x in sorted((d/'tmp').iterdir())]}
post={'manifestSha256':expected,'head':mf['head'],'base':mf['base'],'overlayChecked':len(mf['overlay']),'approvedAssetsChecked':len(mf['approvedAssets']),'frozenMismatch':bad,'frozenEntryCount':len(a),'privateEntryCount':len(b),'frozenVsPrivateDifferences':diff,'sharedNodeModulesOnlySymlink':b.get('node_modules'),'everyRecordedFixtureInputHashVerified':checks,'patchSha256':sha(r/'private-test-only.patch'),'M17ContractCopySha256':sha(r/'M17-A2.0-contract.md'),'M18ContractCopySha256':sha(r/'M18-B-contract.md')}
(r/'source-post-check.json').write_text(json.dumps(post,ensure_ascii=False,indent=2)+'\n')
evidence_records={}
for run,markers in {
 'group-independent':['DEV12-group-original-data'],
 'private-m14-diagnostic':['DEV12-private-diagnostic-before','DEV12-private-diagnostic-after'],
 'private-m14-fixed':['DEV12-private-diagnostic-before','DEV12-private-diagnostic-after','DEV12-private-M14-data'],
 'lifecycle-fixed-source':['DEV12-lifecycle-data','DEV12-private-ledger-data'],
 'group-same-ms':['DEV12-group-same-ms-data'],
}.items():
 evidence_records[run]={}
 data=(r/run/'output.txt').read_text()
 for marker in markers:
  values=[json.loads(m) for m in re.findall(re.escape(marker)+r' (\{.*\})$',data,flags=re.M)]
  assert values,(run,marker)
  evidence_records[run][marker]=values
(r/'actual-record-extracts.json').write_text(json.dumps(evidence_records,ensure_ascii=False,indent=2)+'\n')
M17=(r/'M17-A2.0-contract.md').read_text()
M18=(r/'M18-B-contract.md').read_text()
def c17(id):
 lines=[x for x in M17.splitlines() if x.startswith('| M17-'+id+' ')]
 assert len(lines)==1,id
 return lines[0]
def c18(id):
 m=re.search(r'^#### M18-'+id+r' · .*?$(.*?)(?=^#{1,4} |\Z)',M18,flags=re.S|re.M)
 assert m,id
 return m.group(0).strip()
def case(id,status,layer,steps,missing,evidence,related=None):
 series='M17' if id.startswith('A') else 'M18';contract=c17(id) if series=='M17' else c18(id)
 return {'id':series+'-'+id,'status':status,'actualLayer':layer,'wholeCasePass':False,'exactOriginalContract':contract,'actualStepsAndAssertions':steps,'notProvedOrBlocked':missing,
  'relatedIssue':related,'evidenceRuns':evidence}
P='PARTIAL_LOCAL'
F='FAIL_PRODUCT_LOCAL_U_I'
NATIVE='受控 driver / current-native / ACL / drain 输入仅证明宿主营运契约；未使用真实供应商模型、独立原生进程或系统 ACL。'
E='本次未启动打包 App；真实原型/页面/用户操作 E 未执行。'
issue='DEV12-GROUP-FIFO-SAME-MS：同成员 group / Work 请求同 created_at 时，两侧严格 created_at<? 漏掉更早实际接受者，迟到请求先申请会错领；两顺序实际原服务均 FAIL。'
cases=[
case('A001',P,'I 本地原 M14 / 受控协议',[
 '原普通 Task 实际 AgentTaskService/DelegationService/M14 原收据、原独立 child、队列与结果既有路径继续；普通 child 重做保持原 Task/绑定，正常轮次保留 owner/binding。',
 '两个普通独立 Task 在 Git/SVN/plain 同根受控协议活动重叠；原 Host 逻辑不是管理 Work；受管同一 Task 的普通输入/配置入口拒绝但独立普通 Task 不变。'],[NATIVE,E,'尚未在真实 App 执行原普通自然语言委派、原导航及旧记录视图。'],['current-local','ordinary-regression']),
case('A002',P,'U/I 生产群入口、SQLite、AgentRunService、HostTools / 受控 protocol',[
 '步骤1：真实 BotNativeQualification 无支持时实际群普通问题 response blocked，原 request 重复不新增，Agent Task / Work / WorkRun / capability_run 增量均0。',
 '受控资格正向，负责人实际稳定实例得到两原问题；同一隐藏 M14 Task 两 turn，原问题全文字节通过当前实际 wy_work_context / wy_work_input；仅首问实际协议答复落原 item，第二问 issued unknown。无正式 WorkRun。',
 '步骤2–3：现行独立明确目标创建唯一 draft 和附件、实际准备 carrier；普通群问题与明确目标分流，未确认没有正式 WorkRun；输入异意图同键拒绝。'],[NATIVE,E,'真实经理自然答复、产品经理专业准备、全部真实协作和新增目标确认 UI/原 Git、取消草案全过程未由本组验。'],['current-local','group-independent'],issue),
case('A006',P,'U/I 现行群 supplement regression',[
 '步骤1：原已接受 Work 群普通补充文本发到原冻结负责人 Task，另新 turn 不增 Task，确认/Work 状态不变，成员显示下一版不改原归属。'],[NATIVE,E,'本次没有重做 DEV08/DEV11 已执行的完整重大变更与返工验。'],['current-local']),
case('A023',P,'I 实际 M14 Delegate / SQLite + 受控派发输入',[
 '步骤2–4 局部：实际 delegateManaged 对原父 Run 产生明确 child/delegation/turn，同原键幂等；两个同名 child 使用真实不同私有根；受管提示是固定宿主读取入口，不把 raw 指令当授权；私有根身份不符拒。',
 '实际 reattempt 接受同原 Task/delegation/new original turn；关系和 requestKey/parentTask/parentRun/parentTurn 均由实际持久原件核，非另执行器。'],[NATIVE,E,'真实负责人工具自然调用、完整冻结 Profile/审核/权限以及异来源原 UI 的全正式序列未验。'],['private-m14-fixed','lifecycle-fixed-source','current-local']),
case('A031',P,'I 真实私有版本 / M14 lifecycle 和原委派 reattempt / controlled review evidence',[
 '步骤1–3 局部：真实 A V1 产物及当版独立 B 结构化 FAIL，实际终态释放后业务 rework 才可受理；真实 private workspace ledger 复用原 A 成员/Task/root/delegation/binding，产生新 turn/ordinal2。',
 '实际 DelegationService 独立核同原 child/delegation/绑定、同 nativeId（替身）、同真实原目录、raw 原 draft hash，旧/新回执不混淆。',
 '步骤4 局部：V2 新原件及 V1 旧正文/hash 与两历史版本保留；原任务第二受控回合实际 completed。'],[NATIVE,E,'没有真实业务缺陷的模型执行、V2 的独立 B 当前 PASS 与实际 QA 全链。'],['private-m14-fixed','lifecycle-fixed-source']),
case('A048',F,'U/I 真 SQLite 与生产 BotAdmissionService / BotGroupConversationService；S/E/native 不执行',[
 '步骤1–4 正常顺序局部：实际同成员 Work 活动时两普通群问题及后来 Work 等待；第一问实际 host 原答复，physical drain 受控未真时不释放；释放后早 group/Work 领取，共用稳定槽；旧 issued unknown 阻止另一 Work 且新 SQLite owner 不重放。',
 '新增同毫秒边界真实原服务：已有成员 active 时依实际调用顺序接受 group→Work 或 Work→group，双方 created_at=1796652000000 且 queued；释放原活动后先请求迟到者，正式应拒绝，实测两例都 granted=true，迟到者 claimed / 早者 queued。没有改时间戳或绕实际入口；不是服务重复调用松预期。'],[NATIVE,E,'同成员真实活动峰值、冻结修订切换及物理进程/系统级验证未执行。'],['group-independent','group-same-ms'],issue),
case('A049',P,'I 真实两独立物理根及受控 M14 activity',[
 '步骤1–4 局部：两同名私有实际 child 的 Task、真实 cwd、DriverOpenOptions、raw draft 字节隔离；A reattempt 时 B 保持原活跃 Run；分别受控 terminal 成功。',
 '普通同根 Git/SVN/plain 和独立 Git worktree 管理/实际本地文件与 Git 结果回归。'],[NATIVE,'正式两个实际同模型不同实例、独立真实 worktree 的真实 PID/native 活跃重叠和 S 未验。'],['private-m14-fixed','ordinary-regression','current-local']),
case('A050',P,'I 真实 DirectoryQueue 及 M14 ordinary regressions',[
 '实际共享根受管 writer active，普通后继 same physical identity 实入原 SQLite FIFO；未释放时不能取得，原 M14 terminal 本身不能释放，actual queue 与原 admission 安全释放后普通后继取得。',
 '实际 ordinary Git 串行、普通同根非冲突并行以及另任务不受影响回归。'],[NATIVE,E,'正式 O 先占原生物理写活动再 Bot A/Q，以及完整等价路径/S 场景本轮未做。'],['lifecycle-fixed-source','ordinary-regression']),
case('A051',P,'I 既有普通 M14 / actual Git/SVN/plain / scripted protocol',[
 '步骤1–2、4 局部：原普通独立同根 Task 的实际运行/历史与绑定保持，允许无 M17 绑定的原语义并行；同名 Git parents 真 worktree 独立。原普通输入/配置不被受管 ownership gate 误锁。'],[NATIVE,E,'真实 native/系统活动及同轮另外 Bot 请求的完整组合未验。'],['current-local','ordinary-regression']),
case('A054',P,'U/I actual admission/queue and private rework ledger',[
 '步骤1–4 局部：V1 发布而原运行/终结但未安全排空时 lifecycle 不得结算；实际 queue release 与原对象释放均需证据，原实际成员审批槽可后继；B 对 V1 FAIL 后 A 原 Task、original delegate、root、binding 重新受理。',
 '普通后续队列与同成员 group/Work 普通递增 clock 顺序已实证；同毫秒跨 lane 有 A048 新红，不能宣称通用稳定 FIFO。'],[NATIVE,E,'同正式 A W1/另 W2/B 真实模型与完整重新排队时序/物理 drain 未验。'],['lifecycle-fixed-source','group-independent','ordinary-regression','group-same-ms'],issue),
case('A055',P,'U/I production queue/admission no current proof',[
 '步骤1–2 局部：当前 ACL 证明由 adapter明确 absent 时 actual claim=false，实际 DirectoryQueue 无占用；合法受控证明后实际原 task/turn claim + budget issue；真实 terminal 后错原回执/不完整排空拒绝。'],[NATIVE,'没有实际 native 启动前物理故障和完整另一工作预算/资源对照；S未验。'],['lifecycle-fixed-source']),
case('A056',P,'I actual queue + ordinary cancellation / controlled drain',[
 '步骤2–4 局部：当前 terminal 仍缺 drain、wrong receipt、后代未 drain、仅实际 queue 行释放缺 Work/M14 release event 不能通过；原 type+receipt+queue ended_at 都吻合才 settle/后继领。',
 '既有原普通 stop/cancel/revoke 保留准确 child/owner queue，不干扰独立普通 Task 或计划普通 input；原先 DEV11 管理取消独立红复验未重复计。'],[NATIVE,E,'真实 UI 取消、独立 native 后代/实际 stopping 及系统不误停未验。'],['lifecycle-fixed-source','ordinary-regression']),
case('A060',P,'I actual SQLite reopen with controlled issued unknown',[
 '步骤1–3局部：群两问题同原 hidden Task，第二问确实 host issue+scripted protocol started 后 unknown；旧 store/conv 关闭，真实独立 SQLite 连接 new owner recover，原 group Task/turn/state unknown、无 reply；另一同成员 Work 原队列仍不领；重复原 request 无第三次 native dispatch。',
 'M14 actual original receipt、精确 wrong identity 和 missing release 记录不会确认 safe terminal。'],[NATIVE,'未做实际宿主 SIGKILL、物理 owner/drain、正式 Work 所有崩溃窗口及用户继续；DEV11 原未发/已发未知验不重复计。'],['group-independent','lifecycle-fixed-source']),
case('A064',P,'I original M14/M16 queue and ordinary input route regression',[
 '步骤3–4 局部：普通未绑定 route 仍按原队列，续作 accepted queue 的 FIFO、取消其原等待项、独立普通任务不变；M16 scheduler 新/复用/后代 ownership 不隐藏普通任务和 ordinary Stop 精确处理。'],[NATIVE,E,'正式隔离 App 重开、两个 Work 显式继续/取消的全链未验。'],['ordinary-regression','current-local']),
case('A084',P,'U/I actual private workspace / canonical version store and group carrier',[
 '步骤2–3局部：实际 Work node 具有 private-work-documents、无 project path; BotPrivateWorkspaceService 生产代码生成真实隔离根与 drafts、唯一 UUID/设备 inode；同 Work 两实际角色各独立根、canonical 原件由现行内容服务记录版本，返工保持原 role root。',
 '步骤4局部：普通群答疑只有 hidden group Task、其私有物理根空、没有复制实际项目文件或正式 Work/WorkRun，实际 host 当前输入入口提供确切问题。'],[NATIVE,E,'正式真实经理/产品/下游的准备→接受同 Work 逻辑根全链、多 Work/项目、全部必要模板及真实会话接力未验。'],['group-independent','lifecycle-fixed-source','private-m14-fixed']),
case('A085',P,'U/I actual immutable content and root records',[
 '步骤1、3–5局部：A V1 真实发布原字节、structured B FAIL；A 同原 Task、绑定/根安全 reattempt V2 新文件且 V1 原 markdown/摘要、历史两版；旧 attempt 不可冒 current(root)，当前 same physical identity 且原独立 draft bytes 不变。',
 '私有 M14 raw draft 的同名分离及 symlink descriptor/替换拒绝；已记录旧物理 root/first_attempt 与当前 attempt。'],[NATIVE,E,'未执行所有类型/错模板/错身份/旧 V1 PASS/current binding 实际 ACL、独立 Work 全流程。'],['private-m14-fixed','lifecycle-fixed-source']),
case('A086',P,'I true local physical roots / controlled host permission',[
 '步骤1–3局部：同名 A/B 文件分别实际写在独立物理 fixture roots；原 author reattempt 仍同原根，两文件 hash 不变；项目文件没有复制。另一根描述替代拒绝，当前 drafts directory 被本轮合成 symlink 替换后拒绝。无硬权限强制推断。',
 '实际 HostTools 群当前仅 context/input，外部 ref 和计划写动作受控 Host 拒绝；授权 adapter 改 missing 时 current read 拒绝。'],[NATIVE,E,'实际系统 ACL、真实各 driver 读写及真实撤权/其它 Work/Git 完整组合未验；不能以 hash/路径作为 ACL。'],['group-independent','private-m14-fixed','lifecycle-fixed-source']),
case('A103',P,'I true host path identity and group scope / controlled policy',[
 '步骤1–2、3–5 局部：实际 M14 委派 target_json/真实 cwd/原 member workspace path 身份、固定宿主输入入口；不同 root/本地 symlink 拒；群实际 HostTools 仅读取当前唯一问句，异 ref/plan 变更拒、controlled current permission false 拒；未证 native 正式资格0 task/run；shared/private current proof 缺少不授 slot。'],
 [NATIVE,E,'三实际批准 driver 的原生权限强制、合法只读/写自身草稿、真实 ACL 拒绝与实际撤权及系统取证未验，不能宣称权限通过。'],['group-independent','private-m14-fixed','lifecycle-fixed-source','current-local']),
case('A105',P,'U/I current exact M14 original retained result and actual file storage',[
 '步骤3：2026-12-07 DEV12 current B080 原件截断场景；真实 M14 raw SQLite 截断仅 summary 不计完整，补实际同原件全量 disk 字节且保持 result identity；以后删除实际 artifact 则完整性 false/non-current，原 digest/ID保持，未完整消费拒。'],
 [NATIVE,E,'真实 native 结果通知/完整消费、乱序重复、独立真实模型唤醒、所有版本和重启 View未复验。'],['current-local']),
case('B020',P,'U/I actual group service / hidden M14 and controlled dialogue',[
 '步骤1：无合资格实际 supplier 真实阻塞、0新 Task/Work/WorkRun/native Run；有明确 controlled qualification 时真实负责人固定成员原 Task 两问题、逐问 turn/actual host 原答复，无正式 WorkRun/普通侧栏新 Task。',
 '步骤2：明确目标现行服务建唯一独立 draft+附件、hidden preparation identity，普通问答与明确目标分流。'],[NATIVE,E,'正式官方研发经理真实自然沟通、群列表 W1/W2 自动聚焦实际页面及独立真实会话未验。'],['current-local','group-independent'],issue),
case('B021',P,'U/I actual preparation identity only',[
 '步骤1、3局部：现行明确短目标/附件由实际 Work 服务创建原独立 draft，真实 scoped M14 preparation carrier 且无重复确认/假 Run；群普通问答不自动转正式研发。'],[NATIVE,E,'实际 PM、其他专业协作、用户补问、经理确认稿及完整原文/原型、真实生产目录约束未验。'],['current-local']),
case('B038',P,'U/I actual private author version/rework ledger',[
 '步骤1–2局部：A V1 actual artifact+独立 B 受控证据 FAIL；A 原 Task/Binding/root 再受理 ordinal2、V2，新实际回执与 V1 原件/历史保持。'],[NATIVE,E,'实际模型缺陷检测与 V2 独立 B 当前 PASS、QA及下游状态 UI未验。'],['private-m14-fixed','lifecycle-fixed-source']),
case('B041',F,'U/I actual group/Work shared member scope; product FIFO edge fail',[
 '步骤1–3局部：正常跨 lane 稳定成员槽互斥并可按不同时钟先后领取；受控资格不在时不建 fake Task/Run。',
 '共同时间戳的两个真实接受顺序实际晚者先申请都错领，同 M17-A048 本地缺陷；原早者 queued/晚者 claimed，不是并行峰值2但顺序判据 FAIL。'],[NATIVE,E,'真实多个模型/修订/同项目不同稳定成员的实际部署与页面、全部 W1/W2/W3 未验。'],['group-independent','group-same-ms'],issue),
case('B042',P,'U/I actual lifecycle / governed roots and receipt',[
 '步骤1–2局部：真实 host original M14 terminates only after exact admission/queue and release receipts; B FAIL 后 A 原 child/root/binding 重领，V1/V2 保留。',
 '正常 group/Work FIFO 与原 ordinary queue regressions通过；同毫秒跨 lane 的顺序实际 red，不能覆盖通用稳定 FIFO。'],[NATIVE,E,'真实 W1/W2/W3/A/B 全部 native 与 UI 取消等待项未验。'],['lifecycle-fixed-source','ordinary-regression','group-independent','group-same-ms'],issue),
case('B046',P,'U/I actual private SQLite owner restart, synthetic issued state',[
 '步骤2–3局部：群实际原载体第二问 host issue 后 scripted unknown；新真实 SQLite owner recover 后 same task/turn、原 unknown、无 reply，原队列未放行，原 key 重复也无新 native 调用。'],[NATIVE,E,'未终止/重开实际 App，真实物理组排空及其它待审 Work 全场景未验。'],['group-independent']),
case('B064',P,'I original local M14/M16 regression; M13 local broker environment blocked',[
 '步骤1：既有普通 M14 原 Task/原委派/续作与真实文件/本地 Git/SVN/plain 等不回退；无 managed ownership 的普通 route 不误锁；用 controlled protocol，不是真实 provider。',
 '步骤3局部：M16 ordinary/scheduled 原队列、Stop、隐蔽管理归属针对现行测试实测21例组中3例绿。',
 '步骤2相关 M13/M14 host-only capability 测试 beforeEach CAPABILITY_UNAVAILABLE；私有 AF_UNIX 短路径诊断 bind EPerm errno1。原测试业务断言未开始；协调者其他经允许环境证据不在本组归账。'],[NATIVE,E,'正式实际 Skills 目录选择/移除与 M13 host-only local bridge 在本组环境受阻，完整 App 与外部触发状态未验。'],['current-local','ordinary-regression','m13-host-only']),
case('B072',P,'U/I actual private roots, history, original M14 paths',[
 '步骤2–4局部：同名 A/B 草稿真实独立目录分离，当前 Work dossier 原版本 V1/V2 使用实际 canonical repo；同作者 reattempt 原 Task/原私有 root/原 binding 复用，旧物理 root ledger/版本不覆盖，symlink 身份变化拒；ordinary group no Work artifact，未复制项目文件。'],[NATIVE,E,'准确 Markdown/原型点击、原窗口/工作区、跨项目实际 ACL及历史链接和所有角色真实写读未验。'],['group-independent','private-m14-fixed','lifecycle-fixed-source']),
case('B080',P,'U/I actual group current input scope, M14 receipt/storage and permission fail-closed',[
 '步骤1–2局部：无真实 qualification fail closed；实际 host 接入口仅获准 current 问题 ref/digest/full read 两次；异 ref/写工具拒，受控授权撤回后读取拒；same binding original receipt 和两问题真实正文逐一记录，没有权限 PASS。',
 '步骤4：原 M14 result truncated/current missing file 不计 complete；actual same key recover full disk bytes 保持原身份；以后实际删除失证，不能消费截断摘要。',
 '真实 lifecycle 核原 terminal receipt、原 Work release/M14 release、物理 queue ended_at 任一缺失拒结算；原 raw 和专业 Gate 分层。'],[NATIVE,E,'实际三 driver ACL、真实读取/写入、全 UI 状态与跨 Work 当前 gate/材料复用及真实效率未验，不重计 DEV11 已有 A104 复验。'],['current-local','group-independent','lifecycle-fixed-source','private-m14-fixed']),
]
# Every original local run is recorded; final state of repeated fixtures is
# derived from the last run for the same exact test name, not total counts.
distinct={}
for name,run in runs.items():
 for q in run['result']['selected']:
  distinct[(q['file'],q['title'])]={'status':q['status'],'run':name,'classification':run['classification']}
totals=collections.Counter(v['status'] for v in distinct.values())
assert len(distinct)==43 and totals=={'passed':40,'failed':3},(len(distinct),totals)
summary={
 'frozenSource':{'root':str(f),'manifest':{'path':str(r/'source-manifest.json'),'sha256':expected},'head':mf['head'],'overlay':266,'approvedAssets':19},
 'environment':{'system':platform.system(),'architecture':platform.machine(),'noExternalNetworksOrProvider':True,'noDailyApp':True,'actualNativeACLProcessProof':False,'scope':'独立真实 U/I 生产服务、SQLite/files/Git，所有 native/drain/ACL 由清楚 controlled fixtures；真实 E/S 未执行'},
 'summary':{'runnerGroups':len(runs),'selectedAttempts':sum(len(x['result']['selected']) for x in runs.values()),'distinctSelectedTests':len(distinct),'finalLocalPassedTests':totals['passed'],'initialFixtureFailedExecutionsRetained':4,'finalProductFailedTests':2,'environmentBlockedTests':1,'finalRawFailedTests':3,'wholeFormalCasesNewlyPassed':0,'directFormalProductFailIDs':['M17-A048','M18-B041'],'wholeFormalCasesStatisticallyCounted':False},
 'fixtureCorrections':[
  {'runs':['private-m14','private-m14-diagnostic','private-m14-fixed'],'rootCause':'原验 B 断言错误读可变 LiveRun.turnId。受控 terminal 后该字段正常清空，原 SQLite turn key 并未消失；诊断两实际完成与exit事件+A completed/B旧live key null。仅冻结 B 原 turnID，不改业务预期，复验两原终态通过。最初/诊断红都保存。'},
  {'runs':['lifecycle-independent','lifecycle-fixed-source'],'rootCause':'测试 executionFixture 展开后 f.source 是 child→actor formatter 函数，误传函数使真实 Zod 在 beginDispatch 拒绝；仅换为原 leader taskId/runId/turnId 三字段，原 lifecycle 判据全绿，保留两红。'}],
 'productIssue':{'id':'DEV12-GROUP-FIFO-SAME-MS','affected':'M17 A048 / R33; M18 B041, 关联 A054/B042','actual':issue,'origin':'生产 group-conversation.ts 的 earlierReady/claim 与 admission-service.ts 的 hasEarlierReady/attachGroupQueue 依赖严格 created_at<?，同毫秒跨 lane 丢失真实先后顺序。','source':'group-same-ms-fixture.ts','sameFixtureSha256':sha(r/'group-same-ms-fixture.ts'),'evidenceRun':'group-same-ms','originalSteps':'原稳定成员正在活动；先后接受两个真实不同 lane 请求，固定共享时钟同一毫秒，双方 actual queued；释放原活动，故意先由晚者尝试，预期 false 而实际 true 两例。没有改写数据库，没有修改业务生产源；两红均保留，无重跑。'},
 'environmentBlock':{'run':'m13-host-only','cause':'beforeEach 的实际 PrivateApplicationBroker.start CAPABILITY_UNAVAILABLE；短私有 TMP 已使用，独立只开本地短 AF_UNIX socket 无连接，bind errno1 Operation not permitted；未开展业务断言，不归产品红。无权限提升或再次跑。','probe':{'path':str(r/'m13-environment-probe.json'),'sha256':sha(r/'m13-environment-probe.json')},'parentSeparateEvidence':'协调者说明其本轮经允许环境的实际本机短 socket 已绿；非本组原件，不合并为本组 PASS。'},
 'sourceIntegrity':{'path':str(r/'source-post-check.json'),'sha256':sha(r/'source-post-check.json')},
 'testOnlyDiff':{'path':str(r/'private-test-only.patch'),'sha256':sha(r/'private-test-only.patch')},
 'contracts':{'M17':{'path':str(r/'M17-A2.0-contract.md'),'sha256':sha(r/'M17-A2.0-contract.md')},'M18':{'path':str(r/'M18-B-contract.md'),'sha256':sha(r/'M18-B-contract.md')}},
 'actualRecords':{'path':str(r/'actual-record-extracts.json'),'sha256':sha(r/'actual-record-extracts.json'),'rootRuns':['group-independent','private-m14-fixed','lifecycle-fixed-source','group-same-ms'],'note':'从保留的原 output 逐字 JSON 解析出实际原件 IDs、hash、路径、turn receipt、drain event 与两同毫秒原始失败。完整原 output、test source 与 Vitest JSON 另保存。'},
 'runs':runs,'formalCases':cases,
 'resourceRelease':{'allCommandChildrenWaited':True,'anyTimeoutOrSignal':False,'actualNativeProcessesSpawned':False,'fixtureRunsClosed':True,'sqliteClosedByFixtureHooks':True,'testPrivateRootsRemoved':True,'independentHostBridgeShortTmpRemoved':True,'independentAFUnixProbeClosedRemoved':True,'remainingInactiveEvidenceOnly':['current-local/tmp/xcrun_db','ordinary-regression/tmp/xcrun_db','private logs/results and isolated caches/fixture snapshots'],'globalProcessesNotEnumeratedOrTouched':True,'detail':'每组原 ChildProcess 等待 exit，全部脚本 finally/afterEach 清理独占 SQLite、AgentRun synthetic instances、own local Git/SVN 临时根、group subscription；M13 beforeEach blocked/short TMP 已清理。没有真实 App 或成员 PID/账号/外网；未触碰他进程。'}
}
(r/'formal-dev12-a-results.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
lines=['# DEV12 A 组独立定向复验（2026-12-08）','',
'## 结论',
'固定 DEV12 生产根，manifest SHA256 '+expected+'，266 overlays + 19 approved assets 全部复核一致。独立冻结 4733 文件/链接，私有副本仅两个测试源变化（所有运行 fixture SHA 核对）。未改公共源码、Git、原型或公共执行账。',
'',
'**40 个 distinct 本地测试最终绿，2 个业务真红（同一 cross-lane FIFO 缺陷），1 个环境阻塞。** 共 47 次选中执行，4 次早期/诊断夹具红均原样保留后更正夹具。共 10 runner；原构建层实际 native/ACL/E/S未执行，**新增完整正式 PASS = 0**。原 formal ID 独立记录；组内用例计数不充正式通过率。',
'','## 真缺陷（优先）',
'**M17-A048 / R33，M18-B041：同时间戳 group / Work FIFO。** 同一实际稳定成员原先在活动中，按两种方向分别实际受理；双方同 clock '+str(evidence_records['group-same-ms']['DEV12-group-same-ms-data'][0]['sharedClock'])+'。释放原活动之后让晚者先申请。预期晚者 false，实测两例 true，晚者 claimed、早者仍 queued。正常不同时钟路径仍有独立绿。源头：两表跨 lane 的较早判断均 created_at<?，没有跨 lane 持久同序。A054/B042相关但不把它们所有步骤推定红。没有改生产或改断言，不重复运行。',
'',
'| 两正式实际顺序 | 较早状态 | 较晚状态 | 实测 |',
'|---|---|---|---|']
for d in evidence_records['group-same-ms']['DEV12-group-same-ms-data']:
 old='group' if d['actualAcceptanceOrder']=='group-first' else 'work'
 lines.append('| '+d['actualAcceptanceOrder']+' | '+str(d['currentGroup'] if old=='group' else d['currentWork'])+' | '+str(d['currentWork'] if old=='group' else d['currentGroup'])+' | lateGranted='+str(d['attemptLater']).lower()+'（应 false） |')
lines+=['','原 fixture '+sha(r/'group-same-ms-fixture.ts')+'；原 stdout '+runs['group-same-ms']['result']['stdoutSha256']+'；Vitest '+runs['group-same-ms']['result']['vitestSha256']+'。','',
'## 本地实际结论（不得冒充真实 native/ACL）',
'- 群普通问题无真实资格 blocked / 零新增 Task、Work、WorkRun、真实 native Run；有受控资格走**生产** AgentRunService + BotHostTools，两个普通问题同一个实际 hidden M14 Task、独立 turn；按原问题全文 hash exact，唯一真实 host tool ref，原答复 item，另一 issued unknown 新 SQLite owner 继续不重放。',
'- 实际 DelegationService 两同名物理私有根独立；有效 reattempt 原 Task / delegation / binding / controlled native / cwd / 原 draft 字节不变，原 parent/key/turn 可核。private-workspace ledger 实际记录 first/current attempt、物理 device/inode；A V1 / B FAIL / A V2 同根且旧 canonical 版本原样。路径 descriptor symlink / 当前 drafts 替换拒，真实 ACL 尚未证。',
'- 实际 M14AttemptLifecycleAuthority + DirectoryQueue。原 terminal 不能代替 actual release，未安全排空或错误 receipt 拒；只 queue 行释放却缺受管原 release 仍拒。删除/改变单项自有测试原件的回滚负例分别核 terminal event、M14 release、Work release、queue ended_at、原 child turn，全部不允许结算；原证恢复才结算及业务 rework。普通后继队列才领取。没有真实 provider/PID/drain。',
'- 现行旧 M14 及 M16 定向 15 当前用例 + 21 追加普通/队列/Git/SVN/plain/停止与调度用例绿。重点同根普通并行、业务委派持久/同原键、原 child 结果/退出和 drain、普通相同目录 FIFO、版本保留、取消/撤销/恢复与普通入口不误纳管。',
'- M13 host-only 用例在 beforeEach 私有 AF_UNIX broker CAPABILITY_UNAVAILABLE；短本地 probe 原地址 51-byte，bind errno1 EPERM；独立短 TMP/probe 已清，未开始业务断言。无权限提升或重试。协调者另有经允许环境绿，非本组通过。',
'- 夹具红保留：私有 M14 读取可变 LiveRun.turnId 在完成后为 null，原两 driver completed/exit 已见；仅冻结 B 原 turn id 后同断言绿。lifecycle 早期错传 f.source 函数，Zod拒；仅改为真实原 leader 三 ID 后原2绿。',
'','## 每个原合同相关局部及缺项','']
for c in cases:
 lines+=['### '+c['id']+' · '+c['status'],
  '实际层：'+c['actualLayer']+'；整例不通过（未补全部约定层）。',
  *['- '+i for i in c['actualStepsAndAssertions']],
  '- 未证：'+'；'.join(c['notProvedOrBlocked']),
  '- 运行：'+', '.join(c['evidenceRuns']),]
 if c['relatedIssue']:lines.append('- 关联：'+c['relatedIssue'])
 lines.append('')
lines+=['## 原始运行与证据校验','| 组 | 选中 | raw 绿/红 | 原回执 stdout SHA256 | 归属 |','|---|---:|---:|---|---|']
for name,v in runs.items():
 rr=v['result'];lines.append('| '+name+' | '+str(len(rr['selected']))+' | '+str(rr['counts']['numPassedTests'])+'/'+str(rr['counts']['numFailedTests'])+' | '+rr['stdoutSha256']+' | '+v['classification']+' |')
lines+=['','- 逐文件/测试完整原结果、原失败栈、fixture SHA、原逐 ID 判据与未证层：formal-dev12-a-results.json。',
 '- 实际原 ID、物理路径、hash、terminal receipt、原 release、同时间戳错领原件：actual-record-extracts.json，SHA '+sha(r/'actual-record-extracts.json')+'。',
 '- 输入冻结与所有原 fixture/run 哈希：source-post-check.json，SHA '+sha(r/'source-post-check.json')+'。',
 '- 仅私有测试差异：private-test-only.patch，SHA '+sha(r/'private-test-only.patch')+'。',
 '- 原合同副本 M17-A2.0-contract.md SHA '+sha(r/'M17-A2.0-contract.md')+'，M18-B-contract.md SHA '+sha(r/'M18-B-contract.md')+'。',
 '- 资源释放：全部独占 runner ChildProcess 已等待 exit，无进程级强杀、超时；独立 SQLite、受控 AgentRun/订阅及实际私有 fixture 根已清理；M13 私有短 TMP/探针已清。仅保留原件/证据目录、两个无活动 xcrun_db cache。没有真实系统 App/用户账户/外网。','']
(r/'formal-dev12-a-results.md').write_text('\n'.join(lines))
print(json.dumps(summary['summary'],ensure_ascii=False,indent=2))
for n in ['source-post-check.json','private-test-only.patch','actual-record-extracts.json','formal-dev12-a-results.json','formal-dev12-a-results.md','m13-environment-probe.json']:
 print(sha(r/n),n)
