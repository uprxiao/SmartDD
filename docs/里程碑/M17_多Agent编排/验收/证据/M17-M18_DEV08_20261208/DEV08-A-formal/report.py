from pathlib import Path
import json,re,hashlib,collections,datetime,platform
root=Path('/private/tmp/willyou-bot-development.g3HVpS');r=root/'DEV08-A-formal';contract=r/'M17-A2.0-contract.md'
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
meta=lambda p:{'path':str(p),'sha256':h(p)}
form={}
for line,row in enumerate(contract.read_text().splitlines(),1):
 if row.startswith('| M17-A'):
  v=[x.strip() for x in row.strip('|').split('|')];title=v[0].split(' ',1)
  form[title[0][4:]]={'id':title[0],'scenario':title[1],'line':line,'requirements':v[1],'requiredLayers':v[2].split('/'),'fixture':v[3],'steps':re.split(r'[；;]\s*(?=[1-9][0-9]*\))',v[4]),'expected':v[5]}
dirs={'A':root/'DEV08-repair-results/A','B-rest':r/'B-unstarted','basis':r/'A006-A011-basis','initial':r/'supplements-core','core':r/'supplements-core-replay','qualification':r/'qualification-and-clock','host':r/'host-route','quality':r/'quality-supplement','retry':r/'retry-and-command','final':r/'final-exact-corrections'}
runs={}
for key,p in dirs.items():
 j=json.loads((p/'vitest.json').read_text());rows=[]
 for t in j['testResults']:
  file=t['name'].split('/DEV08-repair-source/')[-1].split('/DEV08-A-formal/source/')[-1]
  rows.extend({'file':file,'title':x['fullName'],'status':x['status'],'failureMessages':x.get('failureMessages',[])} for x in t['assertionResults'])
 runs[key]={'files':{name:meta(p/name) for name in ('command.json','output.txt','vitest.json','result.json')},'result':json.loads((p/'result.json').read_text()),'assertions':rows}
refs={}
def ref(key,run,file,needle,n=1):
 a=[x for x in runs[run]['assertions'] if x['file'].endswith(file) and needle in x['title']]
 assert len(a)==n,(key,len(a),a)
 assert all(x['status']=='passed' for x in a),(key,a)
 refs[key]={'run':run,'assertions':a,'vitest':runs[run]['files']['vitest.json'],'stdout':runs[run]['files']['output.txt']}
W='work-launch.test.ts';P='plan-service.test.ts';T='team-service.test.ts';R='bots-workspace.test.tsx';D='delegation-service.test.ts'
tests={
 'a006-propose':('core',P,'DEV08 formal A006'),
 'a006-reply':('qualification',W,'DEV08 exact A006'),
 'a006-origin-safety':('basis',P,'A006: original unknown or unsettled'),
 'a011-basis':('basis',P,'A011: production preflight'),
 'a011-faults':('qualification',P,'DEV08 qualification A011 independent'),
 'a011-settlement':('qualification',P,'DEV08 qualification A011-A015'),
 'a015-timing':('qualification',W,'DEV08 exact A015'),
 'host-route':('final',P,'DEV08 host I'),
 'a022':('core',P,'DEV08 formal A022'),
 'a026':('core',P,'DEV08 formal A026'),
 'a028':('initial',P,'DEV08 formal A028'),
 'a029-031':('quality',P,'DEV08 quality A029 A030 A031'),
 'a034-035':('quality',P,'DEV08 quality A034 A035'),
 'a035-pass4':('core',P,'DEV08 formal A035'),
 'a036':('retry',P,'DEV08 additional A036'),
 'a040':('quality',P,'DEV08 quality A040'),
 'a042-local':('core',P,'DEV08 formal A042'),
 'a042-real-command':('retry',P,'DEV08 additional A042'),
 'migration-corrected':('final','migrations.test.ts','creates the schema on an empty database and records the hash'),
 'a002-question':('A',W,'ordinary/ambiguous group messages are original receipts'),
 'a002-goal':('A',W,'explicit short goal creates one exact draft'),
 'a002-rollback':('A',W,'failed group message insert rolls back'),
 'a002-queue':('A',W,'actual local group receipt reuses the same M14'),
 'a002-cancel':('A',W,'draft cancellation is historical and idempotent'),
 'a002-renderer':('A',R,'sends ordinary and explicit new goal without entering'),
 'a002-renderer-key':('A',R,'after unknown group transport asks the original key'),
 'a015-five':('A',W,'common exact deadline in',5),
 'a015-restart':('A',W,'restart uses persisted clock/uptime'),
 'a015-invalid':('A',W,'invalid sampling and boot change'),
 'a015-expired-new':('A',W,'an expired original discovered by a forbidden fresh key'),
 'a016-other-key':('A',W,'selected role order is normalized'),
 'a016-dual':('A',W,'separate SQLite connections see only one terminal outcome'),
 'a016-accepted':('A',W,'one transaction accepts one original WorkRun'),
 'a016-renderer':('A',R,'persists original launch key across view recreation'),
 'a011-proof-revoked':('A',W,'actual host proof drift or revocation'),
 'a011-budget':('A',P,'work-level managed-turn limit includes all roles'),
 'a011-budget-drift':('A',P,'budget revision or actual model choice drift'),
 'a021-scope':('A',P,'independent writers cannot claim overlapping paths'),
 'a021-validation':('A',P,'aggregate multiple semantic failures'),
 'a022-regression':('A',P,'formal revision can preserve issued contracts'),
 'a024-handoff':('A',P,'prepared handoff is immutable and one original key'),
 'a025-leader':('A',P,'actual leader/source/profile/started native identity'),
 'a025-default':('A',P,'explicit valid candidate supersedes default'),
 'a029-config':('A',T,'distinct reviewers are actual same-team members'),
 'a029-seed':('A',T,'resolves only selected actual source slots'),
 'a029-frozen':('A',P,'frozen typed rule, exact dimensions'),
 'a029-quality':('A',P,'exact current author output, separate actual independent dimensions'),
 'a032-unknown':('A',P,'actual result identity/unknown/full-output/consumer'),
 'a033-blocked':('A',P,'BLOCKED same target version may be verifiably retried'),
 'a034-four':('A',P,'four different current versions/business FAILs'),
 'a037-worktree':('B-rest',D,'Git child runs in the mapped host worktree'),
 'a037-isolation':('B-rest',D,'concurrent Git parents with identically named delegations'),
 'a037-dirty':('B-rest',D,'Git defaults to serial shared writing, with visible uncommitted input'),
 'a039-range':('B-rest',D,'rework before the first result is merged includes'),
 'a039-commit-failure':('B-rest',D,'reports an unsuccessful worktree commit'),
 'a039-read-verification':('B-rest',D,'explicit read-only check observes both unmerged and integrated states'),
 'a039-partial':('B-rest',D,'failed worktree with partial changes retains evidence'),
 'a026-ordinary-recursion':('B-rest',D,'four worktree children occupy the host limit, and a child cannot create another delegation'),
 'a041-m14-read-not-verified':('B-rest',D,'a read request the host cannot prove read-only'),
 'a042-retained':('A',P,'missing original retained evidence cannot pass'),
 'a043-method':('A',P,'verifies the actual installed complete official method hash'),
}
for k,v in tests.items():ref(k,*v)
oldreport=root/'DEV07-A-formal/formal-a-results.json';oldreport2=root/'DEV07-A-fixes-formal/formal-a-fixes-results.json'
for old in json.loads(oldreport.read_text())['cases']:
 if old['id'] in ['M17-A020','M17-A021','M17-A024','M17-A032','M17-A036','M17-A038','M17-A043']:
  refs['prior-'+old['id'][4:]]={'run':'DEV07 prior; different freeze, not repeated wholesale','report':meta(oldreport),'id':old['id'],'overall':old['overall'],'steps':old['steps'],'boundary':old.get('basisAndBoundary')}
refs['prior-A006-red']={'run':'DEV07 previous formal product gap','report':meta(oldreport2),'id':'M17-A006'}
cases=[]
def S(actual,keys='',state='PARTIAL'):return {'state':state,'actual':actual,'evidenceRefs':keys.split() if keys else []}
def C(id,status,layers,steps,remaining):
 f=form[id];assert len(f['steps'])==len(steps),(id,f['steps'],len(steps))
 layerStatus=dict(zip(f['requiredLayers'],layers.split('/')));assert len(layerStatus)==len(f['requiredLayers'])
 for st,orig in zip(steps,f['steps']):
  st['originalStep']=orig;assert all(e in refs for e in st['evidenceRefs']),(id,st)
 cases.append({**f,'status':status,'wholePASS':status=='PASS','layerStatus':layerStatus,'stepResults':steps,'remaining':remaining})
C('A002','PARTIAL','PARTIAL/PARTIAL/BLOCKED',[
 S('真实BotGroupService持久普通question/负责人ID原收据；缺真实普通群channel，明确blocked，0Work/task，无真实回答。','a002-question a002-renderer'),
 S('明确目标同事务创建准确Work及附件，消息失败原事务回滚；显式synthetic readiness只排原负责人Task与补充turn，真实专业准备未执行。','a002-goal a002-rollback a002-queue'),
 S('草案无AC不让确认，0 formal/native/capability run；renderer合成RPC原键恢复，真实Git无写未验。','a002-goal a002-queue a002-renderer-key'),
 S('取消未受理草案保原历史、0Run。','a002-cancel a002-goal','PASS')],
 '真实普通负责人Q&A、产品经理/内部交接、Native、实际Git与E缺。')
C('A006','PARTIAL','PASS/PARTIAL/BLOCKED',[
 S('实际accepted/running Work普通群补充消息保存原字节/原键，原确认、需求、turn数完全不变；明确blocked“不在准备阶段”，未真正送负责人。','a006-reply'),
 S('真实 registered RPC synthetic sender 未信任拒；有效原提案同key幂等、异意图拒；W1 pause，待确认期间continue/新派发/plan拒；W2独立不停止。','a006-propose','PASS'),
 S('真实SQLite旧revision、附件原字节、冻结全Team原snapshot/receipt保存；新确认前待收尾/unknown拒，旧事实保持，旧产物不能用于执行。','a006-propose a006-origin-safety','PASS'),
 S('原候选digest准确确认，错摘要/反转决定拒；同WorkRun新revision/confirm/plan；换作者拒，安全返工proof缺拒；实际同M14 Task/binding新turn/attempt、V2与下游精确current ref、独立W2不变；native proofs synthetic。','a006-propose a040','PASS')],
 'DEV07正向重大变更缺陷已在本地底座修复。accepted普通reply仍blocked；host-tools.ts wy_work_dispatch 明确未核原子任务同会话返工，真实Native/实际同会话提交和E未完成。')
C('A011','PARTIAL','PASS/PARTIAL/BLOCKED/BLOCKED',[
 S('各独立故障从真实原确认/计划候选建立。','a011-basis a011-faults','PASS'),
 S('生产BotNativeQualification逐项观察本地fixture catalog Profile/model/offering/effort，实际官方包字节修改、真目录缺失、必要reviewer禁用、只读/硬金额无权威分别拒；非真实供应商结果。','a011-faults a011-budget a011-budget-drift'),
 S('故障原凭据accept重复相同终结，0Run/节点；准备后的offering失效把历史checks与实际settlementChecks分存，原拒0admission。','a011-faults a011-settlement','PASS'),
 S('修好本地metadata且带原拒回执才新key；生产wrapper实际封存+同事务到唯一SQLite fixture-admission，只是显式synthetic qualified对照。','a011-settlement')],
 '无生产安装的真实qualified supplier；真实profile/model/方法加载、系统硬只读和硬金额正向E/S待验。')
C('A015','PARTIAL','PASS/PASS/BLOCKED',[
 S('五入口时控期限前999 prepared，settlementChecks=null。','a015-five a015-timing','PASS'),
 S('五独立入口到期expired/0Run、原checks/理由不变，timing拒绝不能产生虚构新预检诊断。','a015-five a015-timing','PASS'),
 S('实际重开DB、回拨/boot/不可核clock拒，后host proof变化不覆盖旧expired。','a015-restart a015-invalid a015-expired-new a015-timing','PASS'),
 S('实际原键list/get保留，renderer合成RPC原键找回，非打包App。','a015-timing a016-renderer','PASS')],'本地U/I通过，E未执行。')
C('A016','PARTIAL','PASS/PASS/BLOCKED',[
 S('提供真实本地观察配置失效原拒收据/0Run，原历史与实际拒诊断分开。','a011-settlement a011-proof-revoked','PASS'),
 S('恢复后需原明确拒且无Run才新key；新准备与旧原key分离。','a011-settlement a015-expired-new','PASS'),
 S('prepared/unknown换键拒，独立连接withdraw/accept先后仍通过；原lost withdrawal fixture前轮保留不重复。','a016-other-key a016-dual a011-settlement','PASS'),
 S('已接受唯一Run；实际新连接恢复新旧receipt精确，renderer原键查询合成边界。','a011-settlement a016-accepted a016-renderer','PASS')],'本地U/I通过，E与真实native未执行。')
C('A020','PASS','PASS/PASS',[
 S('真实BotHostTools wy_work_submit_plan/ManagedContextController/实际BotContextRuntime经当前全输入gate提交各独立自依赖/循环/悬空/错交付/不可达孤立节点/空交付与缺验收、缺验证负例。scripted native/ACL qualification明确synthetic。','host-route','PASS'),
 S('实际每个拒diagnostic和原document可核，旧sealed原件始终相同。','host-route','PASS'),
 S('经真实HostTool试领非法节点拒，0attempt/0child。','host-route','PASS'),
 S('合法候选实际重新applyRevision封存，原计划保留；正常实际M14原子受理仅一个child/attempt。','host-route','PASS')],
 '仅U/I结构本地完整通过；未声称任何真实Native/E/S。原DEV07缺真实Host route现已补齐。')
C('A021','PARTIAL','PASS/PARTIAL',[
 S('同版真实计划无依赖重叠写拒、非法scope/只读写拒；原逐项路径fixture保留。','a021-scope a021-validation prior-A021'),
 S('当前真实Host负例原件、未展开0child；无假授权。','host-route a021-scope','PASS'),
 S('实际合法同文件有序依赖合同验收；原独立前后票交接另证。','a021-scope prior-A021','PASS'),
 S('真实V2 ref/旧版本不再可用于下游，独立M14真实Git工作区同版回归；不是同一个正式Work actualHEAD/ACL。','a040 a037-worktree prior-A021')],
 '同一Work实际Git基线、真实权限范围与前/后票真实native写领取未核。')
C('A022','PARTIAL','PASS/PASS/BLOCKED',[
 S('真实X完成/Yunknown/Zpending/K独立完成；删X、改单Y分别拒issued-node-frozen。','a022','PASS'),
 S('只改Z无reason拒；有理由且保X/Y/K原合同则合法封存。','a022','PASS'),
 S('旧图、原拒document和新图查询可核；原X/K精确ref保留，K gate仍PASS；原Y只同键。','a022','PASS'),
 S('X/K complete,Yunknown,Zpending；Z唯一新attempt且无伪child；独立状态不变。','a022','PASS')],
 '本地实际服务图、证据I层通过，实际native队列及E未验。')
C('A023','PARTIAL','PASS/PARTIAL/BLOCKED',[
 S('实际 scripted AgentRunService active lead走BotHostTools；未读current/未读全inputs拒，逐页读后合法prepare/dispatch。','host-route','PASS'),
 S('核真实原key/Handoff、冻结member rev，实际 M14 managedTarget Profile revision/model/effort/tier/物理目录；真实业务scope请求但ACL synthetic，本票无强制review。','host-route'),
 S('非合同profile字段、非当前普通Task来源/合成撤权拒，0额外child。','host-route a025-leader','PASS'),
 S('实际M14 relation/childTask/attempt原受理、重复不发；子Run/turn仍null（明确未许可child native）。','host-route')],
 '真实父/子Native、实际合法child turn和完整E缺。')
C('A024','PRIOR_REUSED','PASS_PRIOR/PASS_PRIOR',[
 S('原DEV07真实M14接受/重复已证；当前实际Host回归同原child/attempt。','prior-A024 host-route','PASS'),
 S('原同key异说明拒、当前原handoff异意图回归仍绿。','prior-A024 a024-handoff','PASS'),
 S('原承诺提交后受控lost ack并原key重查已证；今回不重复。','prior-A024','PRIOR_NOT_REPEAT'),
 S('当前实际Host original receipt匹配M14 relation/attempt/handoff，无伪造子native。','prior-A024 host-route','PASS')],
 '保留原整例证；本轮只受影响回归不重复计入。')
C('A025','PARTIAL','PASS/PARTIAL/BLOCKED',[
 S('实际Host候选外团队、错角色、模型自填score及额外profile字段拒；scope语义同版校验。','host-route a021-validation a025-default','PASS'),
 S('各非法原document/拒因、0非法child/attempt。','host-route','PASS'),
 S('explicit synthetic live authorization撤回拒current read；实际错误Profile/started identity同版测，未证真Profile rev漂移。','host-route a025-leader a011-settlement'),
 S('合法本地Host实际唯一child/attempt，不降档; 真S未测。','host-route')],
 '实际系统ACL和真实Profile/model/revision撤权缺。')
C('A026','PARTIAL','PARTIAL/BLOCKED',[
 S('author完成V1后同绑定synthetic续turn，A实际prepare独立B当前交接并保存派发者；非真实自然交流。','a026'),
 S('B当前结构化PASS后须核原终态；通过后A才可prepare下游C精确V1。','a026'),
 S('实际A非负责人改图拒、B非合法上游派C拒、前置不通过拒；同版M14普通子任务不可再新委派。','a026 a026-ordinary-recursion','PASS'),
 S('真实本地SQLite派发者/接收者/准确ref，native接受行由fixture构造；实际@说明和E未验。','a026')],
 '真实Native直接交接/自然对话与整个Host执行E缺。')
C('A027','BLOCKED','BLOCKED/BLOCKED',[
 S('无两真实作者Native；不能以独立M14局部测试冒真正作者建红测试。','a037-worktree','BLOCKED'),
 S('M14独立Git可实际worktree/commit，不是原正式作者实际文件执行。','a037-worktree a039-commit-failure','BLOCKED'),
 S('真实Bot实现模板缺Git candidate authority拒；不仿真实合法Git。','a028','BLOCKED'),
 S('没有同原生工具/command/exit/候选当前SHA。','a028','BLOCKED')],
 '两真实执行器、实际Git authority/native tool evidence与S均未具备。')
C('A028','PARTIAL','PASS/PARTIAL/BLOCKED',[
 S('实际AgentStore终态尾文含看似JSON/通过，不生成artifact，gate BLOCKED。','a028','PASS'),
 S('缺真实Git proof的实现候选提交拒，本地错误ID/SHA不能变成权威；无真实合法worktree错HEAD对照。','a028'),
 S('无原业务通过或伪artifact。','a028 a042-local','PASS'),
 S('合法独立普通文档当前结构化提交、验证、终态门通过，非原真实Git任务续作。','a028')],
 '真实原Task/Native准确Git SHA及补证运行未验。')
C('A029','PARTIAL','PASS/PARTIAL/BLOCKED',[
 S('官方槽位只物化所选成员，Primary→实际独立B；手工自审/外成员拒，具体冻结审核关系真实；两独立fixture。','a029-seed a029-config a029-frozen','PASS'),
 S('A实际产物，真实前置只能给不同B task/binding审核领取（synthetic native）；非真实自动调度。','a029-031 a029-quality'),
 S('B针对当前V1/V2精确结构化两维FAIL/PASS及真实receipt，未排空前WAITING。','a029-031','PASS'),
 S('同模型具体A/B身份不同，下游只当前V2，未真实官方链/手工链两次native与完整独审规则。','a029-031 a029-frozen')],
 '真实Native/完整实际自动独审与官方、手工两链E缺。')
C('A030','PARTIAL','PASS/PARTIAL/BLOCKED/BLOCKED',[
 S('实际A同绑定另一turn自审、L、其他C绑定尝试B审核全拒，原review行0。','a029-031','PASS'),
 S('错digest/缺证拒；新的B审核当前V2时旧V1回执拒。','a029-031','PASS'),
 S('explicit synthetic B撤权能拒，实际OS/Native权限未撤。','a029-031'),
 S('恢复同B控制许可当前精确V2合法独审，原终态后才放行当前ref。','a029-031')],
 '真实安全撤权、Native/S和实际App E缺。')
C('A031','PARTIAL','PARTIAL/BLOCKED',[
 S('V1真实artifact及原A Task/turn版本可查；业务缺陷证据fixture。','a029-031'),
 S('B具体V1、ISSUE-1和双维结构FAIL/原receipt，重复稳定；非真实独立代码审。','a029-031'),
 S('原A安全同Task/binding、原新attempt/turn独立，历史不混；实际原生同会话线路仍未装。','a029-031 a006-propose'),
 S('V2真实新字节/摘要、B原独立任务新turn判当前PASS，下游准确current；无真实Git和Native tests。','a029-031')],
 '原会话实际返工、Native文件/Git和真实独审E缺。')
C('A032','PARTIAL','PASS/PARTIAL',[
 S('prior issue-less FAIL独立试验仍保留；当前真实review缺证/错来源拒，submitReview逻辑未改。','prior-A032 a029-031','PASS'),
 S('同原有效FAIL重放同receipt/count=1；不同真实版本才有各轮count。','a029-031 a034-035','PASS'),
 S('真实unknown原尝试不再派，只查询原键；原review传输unknown仍缺真实native。','a036 a032-unknown prior-A032'),
 S('当前V1/V2及review旧历史保存、旧V1拒。','a029-031 prior-A032','PASS')],
 '实际原生review transport unknown且真实proof未验证。')
C('A033','PARTIAL','PASS/PARTIAL/BLOCKED/BLOCKED',[
 S('同版fixture B当前目标结构化BLOCKED；无实际只读环境故障/真实SHA。','a033-blocked'),
 S('实际账failureCycle=0，原A artifact不变，gate BLOCKED；非真UI。','a033-blocked','PASS'),
 S('四轮明确FAIL试改BLOCKED拒，原count保留。','a034-four a034-035','PASS'),
 S('没有实际授权scratch或OS只读故障、环境修复。','a041-m14-read-not-verified','BLOCKED'),
 S('受控同B同目标verification-retry明确权威后PASS、无需A新版本；真实排空/Native及测试未发生。','a033-blocked')],
 'S只读/合法scratch与真实同SHA测试、E未做。')
C('A034','PARTIAL','PASS/PASS/BLOCKED',[
 S('真实V1 artifact和不同B实际账、明确FAIL原receipt（evidence synthetic）。','a034-035','PASS'),
 S('原A/B同各自Task、新attempt独立；四版本四明确FAIL，count=4。','a034-035 a034-four','PASS'),
 S('W1 needs-user，W2一直running状态和版本不变，实际负责人汇报尚缺E。','a034-035','PASS'),
 S('第五自动attempt拒，普通continue也不复位，原历史8尝试/4失败并禁止交付。','a034-035','PASS')],
 '本地U/I通过，真实Native四轮及负责人E汇报未执行。')
C('A035','PARTIAL','PARTIAL/PARTIAL/BLOCKED',[
 S('独立三FAIL后第四B当前PASS，必要验证终态后当前下游完成、delivery readiness真（synthetic native）。','a035-pass4','PASS'),
 S('独立四FAIL后新授权未给，第五拒，原count不变；普通continue不能当有界新授权。','a034-035','PASS'),
 S('未找到真实用户“新有界失败处置”正向合同证据，不以普通continue或新需求替代。','a034-035','BLOCKED'),
 S('实际新授权权限/预算/当前复核正向缺；预算边界独立测。','a011-budget','BLOCKED')],
 '四FAIL后真正有界新处置及Native/E欠缺，不能把第四PASS对照当整例。')
C('A036','PARTIAL','PASS/PARTIAL',[
 S('实际AgentStore failed终态，缺排空proof拒，声明安全受控后原failed账留存。','a036','PASS'),
 S('只有同输入digest、明确authority下一次reserveReattempt，同原M14 Task新turn/attempt，非真实自动运行。','a036'),
 S('第二次failed后第三拒、两原回执，0业务review FAIL。','a036','PASS'),
 S('unknown原key不发新尝试、缺权拒；预算硬限及实际档位漂移独立回归。','a036 a011-budget-drift')],
 '当前无自动真实临时故障分类/原生同会话重试线路，不能计完整I。')
C('A037','PARTIAL','PARTIAL/BLOCKED/BLOCKED',[
 S('独立M14真实Git未提交内容回归，非正式同一Work的真实基线。','a037-dirty'),
 S('独立M14不同父/子真实git worktree隔离通过，非正式Bot专属集成。','a037-worktree a037-isolation'),
 S('M14局部host commit真，未实际作者Native及scope写。','a037-worktree'),
 S('正式多票原主目录字节/各分支对账未发生，不碰用户工作区。','a037-dirty')],
 '同一正式Work整套Git基线及真实作者Native/E/S缺。')
C('A038','PARTIAL','PASS/PARTIAL',[
 S('真实依赖质量门未过禁止后票领取；原formal顾及前后票+真实HEAD独立证。','a029-quality prior-A038','PASS'),
 S('V2当前文档/质量门实际核；独立M14真实Git commit/merge read，非同Bot真实集成。','a040 a039-range a039-read-verification'),
 S('真实后票安全reattempt绑定精确V2，旧input已拒；独立M14真worktree，不是同Bot原生领取时间。','a040 a037-worktree'),
 S('真实repo.assertInputsCurrent拒旧V1；原独立Git防旧base证，未正式同Bot实际旧Git提交。','a040 prior-A038')],
 '同一正式Work实际Git集成SHA、领取worktree base和Native开始未核。')
C('A039','PARTIAL','PARTIAL/BLOCKED',[
 S('本地M14未合入前真实初版commit谱系回归，非同Bot真实作者V1。','a039-range'),
 S('M14独立返工原谱系新commit；正式Bot缺实现Git authority。','a039-range a028'),
 S('M14真实range包含V1+返工和只读状态检查，非正式Bot专属集成。','a039-range a039-read-verification'),
 S('真实M14失败commit保原改动/不假成功；未实际正式Bot合并冲突。','a039-commit-failure a039-partial')],
 '正式Bot Git完整谱系集成、冲突、S与真实授权仍缺。')
C('A040','PARTIAL','PARTIAL/PARTIAL/BLOCKED/BLOCKED',[
 S('真实SQLite及文件X V1/Y V1完成并精确相依，Gate与delivery readiness先真，proof synthetic。','a040','PASS'),
 S('合法批准新scope后，X/Y旧输入/质量即失效；重新封存时Y合同不变也pending。','a040','PASS'),
 S('同原Task安全重做X V2/Y V2精准相依，独立W2保持；未覆盖同图不改需求纯上游返工和同图独立Z。','a040'),
 S('旧X/Y的字节真exact可读，但current输入拒、交付not ready，只有当前V2完整重做才绿。','a040','PASS')],
 '同一图独立Z、实际运行Y、真实Git/native和S/E仍缺。')
C('A041','BLOCKED','BLOCKED/BLOCKED',[
 S('未有正式候选SHA硬只读archive及真实B。','a039-read-verification','BLOCKED'),
 S('仅独立本地实际Node oracle、M14独立Git读核，非真实B同正式SHA工具。','a042-real-command a039-read-verification','BLOCKED'),
 S('缺真实OS硬ACL和合法scratch前置，不执行越权写或升级权限，普通M14不证明Bot硬只读。','a041-m14-read-not-verified','BLOCKED'),
 S('正式原worktree前后真实哈希与独立B未发生。','','BLOCKED')],
 '真实S/精确只读执行者/Native tool evidence不可核。')
C('A042','PARTIAL','PASS/PARTIAL/BLOCKED',[
 S('实际本地Node命令red exit1、exit0无检查、精确完整/截断日志，stdout/stderr/exit/digest保留；另未知原ref/缺检查fixture。','a042-real-command a042-local'),
 S('真实BotEvidenceService缺完整proof拒，原红、无检查、未知无readiness；真实命令日志改字节后失效（显式controlled adapter）。','a042-real-command a042-local a042-retained','PASS'),
 S('实际terminal自述JSON不造artifact，原quality BLOCKED；没有真实E的UI人工试改。','a028 a042-local','PASS'),
 S('精确当前本地真实命令+complete/实际字节回执合成适配通过；真实产品命令签发、正式集成SHA和冻结完整验收未执行。','a042-real-command')],
 '实际production host verification adapter、真实native/unknown transport/全验收E缺。')
C('A043','BLOCKED','BLOCKED/BLOCKED',[
 S('prior独立空D21 oracle 0/28 ERROR证保留，不当正式Storage票，今回未重复；无真实票worktree。','prior-A043','BLOCKED'),
 S('无真实本票作者自测、独立审和可核延期资格。','prior-A043','BLOCKED'),
 S('本票/前置/无人负责三真实依赖缺失对照未得，不拿方法装配代替。','prior-A043 a043-method','BLOCKED'),
 S('无真实全票及集成锁SHA，最终28AC不计通过。','prior-A043','BLOCKED')],
 '实际中等项目、正式 I 延期判定和完整集成尚缺。')
ownKeys=['basis','initial','core','qualification','host','quality','retry','final']
selected=[v for k in ownKeys for v in runs[k]['assertions'] if v['status'] not in ('skipped','pending','todo')]
groups=collections.defaultdict(list)
for v in selected:groups[(v['file'],v['title'])].append(v['status'])
assert len(groups)==20 and all(v[-1]=='passed' for v in groups.values()),groups
counts=collections.Counter(v['status'] for v in selected);statusCount=collections.Counter(c['status'] for c in cases)
byB=collections.defaultdict(collections.Counter)
for row in runs['B-rest']['assertions']:byB[row['file']][row['status']]+=1
observed={}
for k in ownKeys:
 txt=re.sub(r'\x1b\[[0-9;]*m','',(dirs[k]/'output.txt').read_text(errors='replace'));obs=[]
 for line in txt.splitlines():
  m=re.search(r'(DEV08-[A-Za-z0-9-]+-data) (\{.*\}|\[.*\])$',line)
  if m:
   try:obs.append({'marker':m[1],'data':json.loads(m[2])})
   except json.JSONDecodeError:pass
 observed[k]=obs
origB=root/'DEV08-results/B'
obj={
 'scope':'DEV08 repaired frozen source; impacted A002/A006/A011/A015/A016 plus A020–A043; actual local U/I, explicit remaining E/S. No real native/provider/system tests. A024 prior PASS not duplicated.',
 'environment':platform.platform(),'time':datetime.datetime.now().astimezone().isoformat(),'formalContract':meta(contract),
 'sourceManifest':meta(r/'source-manifest.json'),'freezeCheck':meta(r/'freeze-check.json'),'sourcePostCheck':meta(r/'source-post-check.json'),'privatePatch':meta(r/'private-test-only.patch'),
 'groupBOriginal':{'command':meta(origB/'command.json'),'output':meta(origB/'output.txt'),'result':meta(origB/'result.json'),'diagnosis':meta(r/'B-timeout-diagnosis.json'),'actualResult':json.loads((origB/'result.json').read_text()),'scope':'58 visible mail-send hook timeouts, elapsed600.01s -15 no complete JSON. Actual loopback bind EPERM. Rest21 never started, no inferred pass. No escalation/no re-run SMTP.'},
 'groupBUnstarted':{'files':runs['B-rest']['files'],'counts':runs['B-rest']['result']['counts'],'perFile':{k:dict(v) for k,v in byB.items()},'rawRed':'migrations.test.ts:139 exact table-list missed intended 0051 bot_group_messages, actual diff only +new table. Preserved red. Private exact expected-list addition single replay PASS. 5 inherent skips=M14 P3 opt-in +4 actual ACP opt-in; SMTP remains blocked.'},
 'groupAReused':{'files':runs['A']['files'],'counts':runs['A']['result']['counts'],'scope':'447/447 green exact repair. Only named passed assertions cited. Not blanket formal credit.'},
 'supplements':{k:{'files':runs[k]['files'],'actualResult':runs[k]['result'],'selectedCounts':dict(collections.Counter(x['status'] for x in runs[k]['assertions'] if x['status'] not in ('skipped','pending','todo')))} for k in ownKeys},
 'supplementAccounting':{'selectedAttempts':len(selected),'passed':counts['passed'],'failed':counts['failed'],'distinctTitles':len(groups),'finalDistinctPassed':len(groups),'note':'3 independently rerun affected basis tests; 16 supplementary distinct workflow tests; 1 migration corrected; Host intentional additional orphan/empty delivery replay not duplicate count; name-filtered tests excluded.'},
 'caseCounts':{'reviewed':len(cases),'statuses':dict(statusCount),'newWholePASS':[c['id'] for c in cases if c['wholePASS']],'priorPASSReused':['M17-A024'],'note':'Only new A020 pure local U/I Host structural pass. No E/S/actual native claimed. Previously complete tests not inflated.'},
 'cases':cases,'evidenceRefs':refs,'observedRawReceiptData':observed,
 'originalRedEvidence':{'SMTP':meta(origB/'output.txt'),'B-migration':runs['B-rest']['files'],'migrationOriginalFixture':meta(r/'B-unstarted/migrations.test.ts.original'),'migrationDiagnosis':meta(r/'B-unstarted/migration-fixture-diagnosis.txt'),'coreInitial':runs['initial']['files'],'coreInitialFixture':meta(r/'supplements-core/plan-service.test.ts.original'),'coreFixtureDiagnosis':meta(r/'supplements-core/fixture-diagnosis.txt'),'priorA006':meta(oldreport2)},
 'resourceRelease':{'allSupplementRunnerWaitedNoTimeout':all(runs[k]['result']['waited'] and not runs[k]['result']['timeout'] for k in ownKeys+['B-rest']),'originalBOwnProcessGroupTerminatedByOwnTimeout':True,'allFormalOwnTmpEmpty':all(not list((dirs[k]/'tmp').glob('*')) for k in ownKeys),'originalTimeoutPrivateTempRetainedEvidence':True,'noSocketsOrFifosObservedInPrivateEvidence':True,'psLimitation':'Sandbox previously denied ps independently. No global process table verification claim; all owned ChildProcess handles waited; only own timeout process group signaled. No daily App/provider/account or other process touched.'}
}
jp=r/'formal-dev08-a-results.json';jp.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
md=['# DEV08 正式复验 A / B 未启动回归','',
 '- 冻结原/修正版均244 overlays +19 approvedAssets 全 SHA 相符；唯一修正版生产变更 work-service.ts 补 import。完整4720 entries，仅三个私有测试文件不同；所有执行夹具 SHA 与留存版本逐项匹配。',
 '- 组B首轮：私有SMTP本地 server.listen 被 sandbox EPERM（独立惰性本地bind探针实证），可见58项10s beforeEach超时；600.01s原runner timeout exit -15，无完整Vitest JSON；21剩余文件未开始，不重跑SMTP、不升级权限。',
 '- 仅首次补原未开始21文件：437项，431绿1夹具红5 inherent skip（M14 P3 +4 ACP opt-in），171.77s无 timeout。全表expected漏0051合法新增表；私有精确补表后单条通过，仍保留原红、不能称B全绿。',
 '- 独立补充26个选中执行结果：21绿5初次夹具红，20个不同测试分别最终全部绿（3修正版基线、16新增workflow、1 migration修正；Host另一次补精确判据不重复计）。',
 '- 正式复核'+str(len(cases))+'个原ID：'+', '.join(f'{k} {v}' for k,v in statusCount.items())+'。仅A020新整例pure U/I结构通过；A024原证不重复加；其它局部U/I不得冒充E/S/native。',
 '- 关键缺项：A006 新提案/实际版本及本地返工账通过，但 accepted普通群 reply仍blocked、HostTools真实same-child native reattempt未装；A011无真实qualified supplier；A035真实新有界失败处置尚缺；A043真实延期/28AC欠缺。','',
 '## 原ID、原步骤与实际结果','']
for c in cases:
 md.append('### '+c['id']+' '+c['scenario']+' · '+c['status']+' · '+' / '.join(k+':'+v for k,v in c['layerStatus'].items()))
 md += ['原预期：'+c['expected'],'']
 for s in c['stepResults']:md.append('- '+s['originalStep']+' — **'+s['state']+'**：'+s['actual']+('（证据键 '+', '.join(s['evidenceRefs'])+'）' if s['evidenceRefs'] else ''))
 md+=['缺项：'+c['remaining'],'']
md+=['## 原始证据与资源释放','']
for k,p in dirs.items():md.append(f"- {k}: {p}；stdout SHA256 {h(p/'output.txt')}；vitest SHA256 {h(p/'vitest.json')}。")
md+=['- 原B timeout：'+str(origB)+'；output SHA '+h(origB/'output.txt')+'；具体诊断 B-timeout-diagnosis.json。',
 '- 原红夹具 supplements-core/plan-service.test.ts.original 及 B-unstarted/migrations.test.ts.original，原日志和诊断保留；当前全部 fixture SHA 在 source-post-check.json 精确验证。',
 '- source-post-check.json 与 private-test-only.patch 证明无生产改动；本JSON含精确原step、实际断言fullName、证据路径hash、真实受控回执ID及前轮证据边界。',
 '- 所有runner已wait；B原私有process group自身timeout终止。正式独立tmp均空，B仅原证据/缓存；无socket/FIFO，系统ps以前拒绝如实说明。未触日常App、真实账号、真实Native/外网或其他进程；无公共账修改。','']
mp=r/'formal-dev08-a-results.md';mp.write_text('\n'.join(md))
print('JSON',jp,h(jp),'MD',mp,h(mp),'case statuses',dict(statusCount),'selected',len(selected),dict(counts),'distinct',len(groups))
