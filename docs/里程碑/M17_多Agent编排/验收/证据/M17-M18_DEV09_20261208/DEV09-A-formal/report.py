from pathlib import Path
import json,hashlib,re,collections,datetime,platform
root=Path('/private/tmp/willyou-bot-development.g3HVpS');r=root/'DEV09-A-formal';contract=r/'M17-A2.0-contract.md'
h=lambda p:hashlib.sha256(p.read_bytes()).hexdigest();meta=lambda p:{'path':str(p),'sha256':h(p)}
form={}
for n,row in enumerate(contract.read_text().splitlines(),1):
 if row.startswith('| M17-A'):
  v=[x.strip() for x in row.strip('|').split('|')];t=v[0].split(' ',1)
  form[t[0][4:]]={'id':t[0],'scenario':t[1],'line':n,'requirements':v[1],'requiredLayers':v[2].split('/'),'fixture':v[3],'steps':re.split(r'[；;]\s*(?=[1-9][0-9]*\))',v[4]),'expected':v[5]}
dirs={x:r/x for x in ['budget-resource','git-pressure','delivery-review','author-queue-replay','recovery','three-state-integrity','three-state-replay','recovery-regressions']};dirs['target']=root/'DEV09-target'
runs={}
for key,p in dirs.items():
 j=json.loads((p/'vitest.json').read_text());rows=[]
 for t in j['testResults']:
  f=t['name'].split('/DEV09-A-formal/source/')[-1].split('/DEV09-source/')[-1]
  rows.extend({'file':f,'title':a['fullName'],'status':a['status'],'failureMessages':a.get('failureMessages',[])} for a in t['assertionResults'])
 files={x:meta(p/x) for x in ['vitest.json','output.txt']}
 if key=='target':files['exit']=meta(p/'exit');result={'exit':int((p/'exit').read_text()),'counts':{k:j.get(k) for k in ['numTotalTests','numPassedTests','numFailedTests','numPendingTests']}}
 else:files.update({x:meta(p/x) for x in ['command.json','result.json']});result=json.loads((p/'result.json').read_text())
 runs[key]={'files':files,'assertions':rows,'result':result}
refs={}
def ref(key,run,file,needle,n=1,status='passed'):
 matches=[x for x in runs[run]['assertions'] if x['file'].endswith(file) and needle in x['title']]
 assert len(matches)==n,(key,len(matches),matches);assert all(x['status']==status for x in matches),(key,matches)
 refs[key]={'run':run,'assertions':matches,'vitest':runs[run]['files']['vitest.json'],'output':runs[run]['files']['output.txt']}
P='plan-service.test.ts';D='delegation-service.test.ts';AR='agent-run-service.test.ts';AT='agent-task-service.test.ts';PR='project-resources.test.ts';MC='managed-client.test.ts'
tests={
 'a048':('budget-resource',P,'DEV09 formal A048'),
 'a050-052':('budget-resource',P,'DEV09 formal A050 A052'),
 'a055-066':('budget-resource',P,'DEV09 formal A055 and A066'),
 'a065-local':('budget-resource',P,'DEV09 formal A065 known'),
 'a065-red':('budget-resource',P,'DEV09 formal RED A065',1,'failed'),
 'a049-053':('git-pressure',P,'DEV09 git A049 A053'),
 'a047':('git-pressure',P,'DEV09 git A047'),
 'a057':('git-pressure',P,'DEV09 pressure A057'),
 'a045-061':('delivery-review',P,'DEV09 workflow A045 A046 A061'),
 'a054':('author-queue-replay',P,'DEV09 workflow A054'),
 'a058-064':('recovery',P,'DEV09 recovery A058 A064'),
 'a060-issued':('recovery',P,'DEV09 recovery A060 issued'),
 'a060-red':('recovery',P,'DEV09 recovery RED A060',1,'failed'),
 'a056-red':('recovery',P,'DEV09 recovery RED A056',1,'failed'),
 'a044':('three-state-integrity',P,'DEV09 extra A044'),
 'a059':('three-state-replay',P,'DEV09 extra A059'),
 'db-shared':('recovery-regressions',MC,'holds shared ownership for the live client'),
 'db-stopped-running-unknown':('recovery-regressions',MC,'recovers only proved stopped reads',6),
 'db-mirror':('recovery-regressions',MC,'does not treat a completed file mirror'),
 'db-live-child':('recovery-regressions',MC,'recovers proven abandoned runs before distribution activation',3),
 'pre-fork':('recovery-regressions',AR,'an integration failure before any native open'),
 'native-binding':('recovery-regressions',AR,'同一兼容身份再次打开'),
 'not-confirmed':('recovery-regressions',AR,'预分配身份未确认前不恢复'),
 'send-unknown':('recovery-regressions',AR,'发送前协议拒绝记失败'),
 'close-normal':('recovery-regressions',AR,'正常关闭：'),
 'startup-still-owned':('recovery-regressions',AR,'NR02：打开失败但原生进程已启动'),
 'ordinary-restart':('recovery-regressions',AT,'上一实例的运行收口为 orphaned'),
 'ordinary-ownership':('recovery-regressions',AT,'M17 managed Work ownership'),
 'cleanup-family':('recovery-regressions',PR,'refuses to permanently delete a delegation family'),
 'cleanup-history':('recovery-regressions',PR,'A78 deletes archived Agent records'),
 'cleanup-child':('recovery-regressions',PR,'R2 refuses deletion while a delegated child'),
 'cleanup-git':('recovery-regressions',PR,'R2 refuses deletion while Git worktree'),
 'cleanup-terminal':('recovery-regressions',PR,'R2 refuses deletion while a manual terminal'),
 'base-qualification':('target',P,'A011: production preflight'),
 'base-gate':('target',P,'exact current author output, separate actual independent dimensions'),
 'base-retained':('target',P,'missing original retained evidence cannot pass'),
 'base-result':('target',P,'actual result identity/unknown/full-output/consumer'),
 'base-slot':('target',P,'same member across Work shares one stable slot'),
 'base-fifo':('target',P,'earlier unready member task does not hold slot'),
 'base-atomic':('target',P,'estimated and in-flight amounts are reserved; failed atomic resource claim'),
 'base-budget-drift':('target',P,'budget revision or actual model choice drift'),
 'base-unknown':('target',P,'unknown original owner retains stable member'),
 'base-recovery':('target',P,'startup owner epoch unknown is retained'),
 'base-run-control':('target',P,'explicit run pause/continue/cancel decisions'),
 'ordinary-parallel':('target',D,'independent tasks in the same Git directory overlap'),
 'ordinary-m14-result':('target',D,'delegation is durable/idempotent and returns before the child starts'),
 'git-current':('target',D,'Git child runs in the mapped host worktree'),
 'git-range':('target',D,'rework before the first result is merged includes'),
 'base-rework-red':('target',D,'managed rework uses the exact previous M14 child',1,'failed'),
}
for k,v in tests.items():ref(k,*v)
cases=[]
def S(actual,keys='',state='PARTIAL'):return {'state':state,'actual':actual,'evidenceRefs':keys.split() if keys else []}
def C(id,status,layers,steps,remaining,red=None):
 f=form[id];assert len(f['steps'])==len(steps),(id,f['steps'],len(steps));layerStatus=dict(zip(f['requiredLayers'],layers.split('/')));assert len(layerStatus)==len(f['requiredLayers'])
 for st,orig in zip(steps,f['steps']):
  st['originalStep']=orig;assert all(x in refs for x in st['evidenceRefs']),(id,st)
 cases.append({**f,'status':status,'wholePASS':False,'layerStatus':layerStatus,'stepResults':steps,'remaining':remaining,'actualBusinessRed':red})
C('A044','PARTIAL','PARTIAL/BLOCKED/BLOCKED',[
 S('真实当前单票文档artifact ref和精确digest锁定；没有真实最终多票集成SHA/全部AC，不以此替代原项目。','a044'),
 S('实际私有独立Node字节SHA oracle exit0，改同物理文件字节真实exit1且quality/交付拒；不是新真实中等项目启动/异常/持久业务oracle。','a044'),
 S('恢复同原精确字节后再次独立执行Node SHA oracle得到exit0；原正式28AC及作者真实用例未执行。','a044'),
 S('该私有artifact before/after SHA相同，实际原件校验与gate有效；未核最终真实Git SHA和完整业务问题。','a044')],
 'F2真实中等项目、全部28AC两次独立和真实作者/Native、S/E均缺。')
C('A045','PARTIAL','PASS/PARTIAL/BLOCKED/BLOCKED',[
 S('实际作者V1验证/transport完成但B待审，及最后下游已PASS仍有active admission两种时点，实际 finalizeDelivery 均拒。','a045-061 base-gate','PASS'),
 S('真实结构化B当前PASS、原终态、下游artifact/质量门全部ready，但仍缺真实交付原收尾proof时拒；仅显式synthetic proof后唯一delivery receipt，无真实Git集成/最终验收。','a045-061'),
 S('真实M14 attempt/turn行+result Revision，actual BotResultService unknown→完整received→同消费者consumed幂等；资源授权原安全drain后释放。M14 relation最终delivered由控制fixture回调，不是实际原parent原生通知/后代。','a045-061 base-result ordinary-m14-result'),
 S('实际 finalizeDelivery 持久提交后受控lost ack，重复及第二真实SQLite连接读取相同terminal/endedAt，work-delivery-verified事件唯一，旧artifact/review/result保持。','a045-061','PASS')],
 '真实M14 queued_for_parent回执消费、真实后代进程/排空、当前Git与28AC、E/S缺；生产BotWorkControl尚不装真实verifyDelivery authority。')
C('A046','PARTIAL','PARTIAL/BLOCKED',[
 S('实际本地最终delivery核准确artifact/Review/Result receipt，真实重新开DB历史可读；非实际负责人的自然交付报告/复盘。','a045-061'),
 S('合成已证native安全交付通过host finalizeDelivery，无额外用户再次验收操作；真实App自主管道未装。','a045-061'),
 S('真实已delivered Work禁止直接提出运行中的需求变更，明确新反馈建立另一draft、未确认不建Run、旧Work完全不变。','a045-061','PASS'),
 S('未发任何外部发布/合主分支/规范或Skill改动，无实际业务守卫端到端验证；不做未授权外部操作。','','BLOCKED')],
 '真实负责人交付复盘/用户反馈完整流程和独立外部授权界面、E缺。')
C('A047','PARTIAL','PARTIAL/BLOCKED',[
 S('实际只在独立私有Git仓库核登记的worktree/branch/base/clean与dirty路径；真实系统Native/活owner未查。','a047'),
 S('实际 GitWorkspaces.removeRegistered 对明确隔离clean注册目标执行非force remove; branch与原intent/history留存、workspace archived。','a047','PASS'),
 S('未登记ID拒/实际dirty worktree 非force拒、独立副本与原目录字节不受影响；当前M14 task/project删除guard拒未完child、Git准备/manual terminal。无正式 Work-aware unknown cleanup统一入口，不用低层helper冒。','a047 cleanup-family cleanup-child cleanup-git cleanup-terminal'),
 S('真实新SQLite连接 archived 原receipt保留，原HEAD/dirty 和另一副本不改；原M14历史及Bot审核版本全链清理未执行。','a047 cleanup-history')],
 '低层注册worktree清理通过；缺正式Work-aware真实活owner、准许/unknown和系统资源排空的清理端到端。')
C('A048','PARTIAL','PASS/PASS/BLOCKED/BLOCKED',[
 S('真实 SQLite M14 pending/claimed/queue/issue intent入账，W1稳定A占用原slot；native活动行受控。','a048','PASS'),
 S('同稳定ID另两Work请求实际queued；原admission重复同id/无额外queue/budget；另一同模型B可同时claimed。','a048','PASS'),
 S('改A展示版本后旧/新member revision不同但同stable ID，W2/W3仍拒；active计数=1，非模型全局锁。','a048','PASS'),
 S('排空proof缺拒release；受控安全真实状态原slot释放后三条原sequence按ready FIFO重领，独立B保留。','a048','PASS')],
 '本地U/I稳定槽和真实SQLite队列通过；真实Native峰值、真实系统资源/用户E/S未测。')
C('A049','PARTIAL','PARTIAL/BLOCKED',[
 S('独立真Git仓库同真实Profile/model的两成员对应实际分隔worktree/注册路径和两普通合法目标。','a049-053'),
 S('真实两个独立admission同一时间claimed，两个受控native行active；没有真实进程重叠。','a049-053'),
 S('M14实际工作副本/物理identity分别不同，实际作者分别写私有A/B文件与Git commit（Agent执行替身而非真实native）；原HEAD/dirty保留。','a049-053'),
 S('真实SQLite release A后B保持active原状态；分别释放safe fixture，实Git仓库独立提交正常。','a049-053','PASS')],
 '同模型原生同时开始、真实PID/turn overlap、真实ACL/容量/S未验。')
C('A050','PARTIAL','PARTIAL/BLOCKED/BLOCKED',[
 S('真实 AgentStore ordinary O activity row（native synthetic），Bot不把O算managed slot。','a050-052'),
 S('实际物理dir和合法私有symlink alias canonical identity相同，A冲突拒且0budget；Q独立private-doc合法claim。','a050-052','PASS'),
 S('O结束前A拒，Q受控活动保持；后已登记手动shell unknown/实际冲突阻塞。A实际claim后新 ordinary 同identity受控、无关域不锁。','a050-052'),
 S('原 O退出和shell受控离域证明后，A原队列id领取，Q不停止，实际释放后同域可用。','a050-052')],
 '真实 ordinary/native实际活动、同域互斥与真实系统权限/E/S缺。')
C('A051','PARTIAL','PARTIAL/BLOCKED/BLOCKED',[
 S('同冻结M14 actual普通入口 scripted driver独立Task回归，原Bot没有独占请求，非真实App。','ordinary-parallel'),
 S('既有普通同Git根两独立任务受控重叠/原native绑定；非真实OS两进程实际写。','ordinary-parallel'),
 S('独立实际测试普通O不是managed、无关Bot Q可claim；当前普通ownership回归不误伤独立普通Task；非同一真实Native运行链。','a050-052 ordinary-ownership'),
 S('真实独立普通M14原接受队列cancel、Task保持准确归属，同版普通回归；实际App工作区原会话未做。','a058-064 ordinary-parallel')],
 '两真实普通Native及无关Bot同时活动、真实写/目录和App E/S未验。')
C('A052','PARTIAL','PARTIAL/BLOCKED/BLOCKED',[
 S('仅受控登记 terminal taskId/initialCwd/currentCwdVerified 替身以及真实物理根；无真实PTY或出生时间。','a050-052'),
 S('实际资源服务对unknown terminal阻止同根，known当前同根仍拒并给具体reason；独立private-doc Q不受影响。','a050-052','PASS'),
 S('受控仅更新该原terminal已可证独立根，A原id方可领取；未杀、未抢实际终端。','a050-052'),
 S('实际保存原terminal list不动、Q原active继续，资源释放后同根可领；普通M14删除terminalguard另绿。','a050-052 cleanup-terminal')],
 '真实本轮PTY、长写后代/实际退出与原生资源硬证明/E/S未运行。')
C('A053','PARTIAL','PARTIAL/BLOCKED',[
 S('两独立Work不同同模型成员、实际真Git工作副本及claimed资源受控。','a049-053'),
 S('实际同时调用 GitWorkspaces.create，同仓metadata worktree add通过首个命令控制门观察第二。真实git命令实际执行，无依赖安装。','a049-053','PASS'),
 S('实际记录worktree add entered/settled时序，峰值1；两实例之后分别claimed/受控原生行active，真实独立源目录写与commit。','a049-053'),
 S('原HEAD和原dirty字节完全保留，两真实副本独立提交不同SHA；各admission独立释放，真Native/集成过程清场未验。','a049-053')],
 '实际同仓Git metadata创建锁通过；真实原生工作重叠/正式Bot集成操作锁及S缺。')
C('A054','PARTIAL','PASS/PASS/BLOCKED/BLOCKED',[
 S('真实作者A的V1已提交并有current validation，actual M14 turn/slot仍active；另Work同stable A原admission queued。','a054','PASS'),
 S('实际作者结束待B review不等于安全slot，缺drain拒；安全受控drain才释放原slot，W2领取，B独立可claim。','a054','PASS'),
 S('真实B结构化FAIL，原A有权same-task reattempt，M14新受控turn/attempt同原binding，先按stable新序排队不插队。','a054','PASS'),
 S('W2运行时W3先排，返工排后；W2安全释放，返工先试仍拒，W3完成后返工按原seq领；整个SQLite真实，native/rework proof synthetic。','a054','PASS')],
 '本地联合队列与安全返工证通过；真实原生A空闲、B审查、same-session回执、系统资源/E/S未做：不沿用另版研究。')
C('A055','PARTIAL','PASS/PASS/BLOCKED',[
 S('实际硬金额缺真实执行证明、物理资格缺失独立拒，无原A slot/budget/实际queue；真实quote仅fixture。','a055-066','PASS'),
 S('另一独立Work可领，A原admission queued但0Run，真实SQLite无部分持有；resource change前后原子recheck独立回归。','a055-066 base-atomic','PASS'),
 S('显式合法次型政策支持A claim，受控确证not-issued且未建原native Run；原安全前drain拒，预算held不释放；真实M14 unforked失败回归独立证。','a055-066 pre-fork','PASS'),
 S('受控原not-issued receipt使预算cancelled、used=0且资源安全释放，下一原admission顺序领；另一实际Work不受影响；unknown另测保留。','a055-066 a060-issued','PASS')],
 '本地联合准入/回执U/I通过；真实启动失败和系统真实未发行/排空S未核。')
C('A056','FAIL','FAIL/BLOCKED/BLOCKED',[
 S('actual Work has accepted未发 M14 child及queued admission。正式最终cancel虽然将admission标cancelled，但底层原agent_turn仍accepted、queuedTurns存在、bot attempt仍dispatched，formal未派发取消不收口。','a056-red','FAIL'),
 S('实际活动另child，cancel请求pendingDrain且Work paused；未安全时finalize拒。native后代安全只是controlled proof。','a056-red','PASS'),
 S('活动未收尾原stable请求保持拒，另Work实际受控active不变。','a056-red','PASS'),
 S('活动原turn被受控取消+精确drain后才finalize；另一Work仍active，但原未发行取取消状态缺陷实际保留。','a056-red','FAIL')],
 '实际U/I业务红；真实UI/Native descendants/系统资源不计。',red={'predicate':'取消未发输入应取得原终结取消收据、不能停在真实M14待发队列','source':'BotWorkControl.finalizeCancellation → BotAdmissionService.cancelQueued（仅更新 bot_admissions），原 AgentStore turn/attempt 未收口','observed':'WorkRun cancelled, admission cancelled, agent_turns accepted still queued, bot_execution_attempts dispatched','originalEvidence':'recovery'})
C('A057','PARTIAL','PARTIAL/BLOCKED/BLOCKED',[
 S('同正式冻结/独立源运行两项目2/4/8个独立Work，每个4请求（3同稳定主+A和1其他同模型）；实际SQLite/资源受控，不启动真实build/driver。','a057'),
 S('每档真实claim/release循环，按原key/sequence无丢失，同稳定实例峰值1、跨成员claimed同时峰值>1；没有真实≥60s原生窗口。','a057'),
 S('独立原a054复核安全放slot/返工、a050共享冲突、a056部分取消另证，不是同一高压真实混合链。','a054 a050-052 a056-red'),
 S('实际每档记录elapsed、rss差值、SQLite页和总唯一请求；实际原生使用量/CPU/长窗口/真实吞吐未测；不冒实际收费或产品容量。','a057')],
 '无真实正式build多Work/≥60s原生长队列、混合真实review/rework/实际系统负荷最终对账/E/S。')
C('A058','PARTIAL','PARTIAL/BLOCKED/BLOCKED',[
 S('真实两Work pending原Task/turn/正文/确认和FIFO留存；没有真实隔离App正常退出，只有实际文件DB新owner。','a058-064 close-normal'),
 S('实际新SQLite service recoverAtStartup两Work awaiting-continue，未显式continue新增native行0，原key/正文不变。','a058-064','PASS'),
 S('真实control.decide指定W1 continue且重复原key同receipt；同原admission/seq领，受控原turn一次M14派发，无真实UI点击。','a058-064'),
 S('W2仍awaiting，普通原M14队列未被唤醒；原known pre-run old held 恢复另一场景见A060红。','a058-064 a060-red')],
 '真实打包App正常退出，协调器真实周期和UI/Native原唤醒E/S未验。')
C('A059','PARTIAL','PARTIAL/BLOCKED/BLOCKED',[
 S('真实本地X产物与原B pending独立review，Y受控已发active，Z同稳定成员accepted queued及原序位同时exist。','a059'),
 S('未对任何真实App或进程执行SIGKILL；保留控制fixture owner/SQLite原行，仅真实新DB连接。','a059','BLOCKED'),
 S('实际 AgentStore.recoverOrphanRuns新owner使Y旧run/turn unknown，X当前文件与原review未执行、Z原accepted不变；未继续前0新增Run。','a059','PASS'),
 S('明确本地continue原Work后未知Y不重发，B独立可领，Z同成员仍等；旧Y未知结果不洗白，非真实同Native新系统输入。','a059'),
 S('受控Y安全物理proof后原Z同id/seq领取，未知旧budget保留；真实FIFO native最终review/交付未发生。','a059')],
 'D22-S1要求真实精确私有宿主故障窗口SIGKILL/原生Y与复验；本地三态证不能记E/S或全例PASS。')
C('A060','FAIL','FAIL/BLOCKED',[
 S('两独立具体情形：实际预留claimed且runId=null/AgentStore accepted；另已发行synthetic native+unknown budget，原key保存。','a060-red a060-issued','PASS'),
 S('实际未终止OS宿主，使用真实新SQLite连接及new owner重启服务；仅受控窗口。','a060-red a060-issued'),
 S('现行recoverPreviousOwners使旧claim unknown，资源原active queue/预算保留；未证排空前拒，新owner不重发；精确not-issued取消预算和安全drain成立。','a060-issued a060-red','PASS'),
 S('已发unknown安全排空后下一原请求按seq领，旧unknown不再派；已确认未发行原accepted输入经安全proof+显式continue后仍只返回released/granted=false，无法原key唤醒。','a060-issued a060-red','FAIL')],
 '真实S故障/物理owner不可核；已证未发行本地正式判据发生业务红。',red={'predicate':'可证未派发原accepted原key/序位能显式wake，不能丢原输入','source':'BotAdmissionService.recoverPreviousOwners/tryClaim/release（existing released admission is terminal）','observed':'runId null, budget cancelled by exact not-issued proof and physical safe fixture, approved continue, original accepted remains, tryClaim returns original released/id/sequence with granted=false','originalEvidence':'recovery'})
C('A061','PARTIAL','PARTIAL/BLOCKED',[
 S('实际本地候选artifact/审核PASS和交付receipt持久完成；交付提交后受控抛lost ack。没有真实私有host进程终止或实际Git集成前后。','a045-061'),
 S('实际新SQLite连接保留原artifact bytes、Review ID、原M14 attempt/result receipt和终态；未新派活。','a045-061','PASS'),
 S('重开后同原finalizeDelivery返回exact settled状态/时间，recoverAtStartup不把delivered重新执行；旧result仍幂等。','a045-061','PASS'),
 S('原attempt集合/版本与review/消费结果完全相同，delivery verified事件仅1；实际Git SHA/原生进程排空未验。','a045-061')],
 'F4四真实crash窗口中的真实终止、实际Git集成及物理/系统安全S未测。')
C('A062','PARTIAL','PARTIAL/BLOCKED',[
 S('同冻结AgentRunService脚本driver普通原绑定、native confirmation与代次/历史记录测试；实际原生历史不存在且不冒握手为完整resume。','native-binding not-confirmed'),
 S('同native id兼容续接与不兼容新绑定的本地脚本合同已验；无真实thread history和真实新旧宿主终止；Codex实际代码 thread/resume excludeTurns=true，生产Bot资格另未安装。','native-binding base-qualification'),
 S('实际未确认绑定不resume、启动前拒有unforked receipt，启动中未知尚存保留occupancy；真实新兼容binding获权流程待验。','not-confirmed pre-fork startup-still-owned'),
 S('同版发送前协议拒/unknown不重发、原orphan历史保留。当前DEV09 managed-rework独立原红保留，不能把另版fix当此冻结native PASS。','send-unknown ordinary-restart base-rework-red')],
 '真实可读原生history、实际thread/binding探测与新旧宿主/PID、真实Native恢复S缺。')
C('A063','PARTIAL','PARTIAL/BLOCKED',[
 S('同冻结真实本地DB文件 acquireDatabaseAccess shared/maintenance gate；两live client维护锁拒；old live/unknown process identity由受控fixture证明，不是两个实际隔离App。','db-shared db-stopped-running-unknown'),
 S('真实维护/启动activation拒旧live/unknown资源，schema/file mirror不能代DB receipt；Bot旧owner epoch unknown保留原slot，不重派。未证明真实普通运行双宿主入口拒。','db-stopped-running-unknown db-mirror db-live-child a060-issued'),
 S('真实local clients.close 后maintenance可取得；无真实宿主进程/组终止，不能声称旧native已安全。','db-shared','PARTIAL'),
 S('实际新DB复核原历史、显式continue后原合法队列按序；已证明未发却永久released另A060红。','db-shared a058-064 a060-issued a060-red')],
 '真实两个隔离App host业务owner/liveness、原生进程/组不误收口和S尚未执行。')
C('A064','PARTIAL','PARTIAL/BLOCKED',[
 S('实际新SQLite owner恢复两Work原状态、M14普通原Task/accepted turn仍在，非实际App re-open。','a058-064','PASS'),
 S('仅W1原continue key，W2不自动发。W2控制cancel的admission为cancelled，但原M14 turn仍accepted，已知A056启动收口缺项，不能计完整取消。','a058-064 a056-red'),
 S('实际普通 AgentTaskService.cancelQueued(original O)只取消原O turn，不受Bot预算或W1状态影响；无真实UI。','a058-064 ordinary-ownership','PASS'),
 S('W1原admission/sequence与新受控M14 run精确，原Ordinary状态独立；W2底层待发残留不得伪称已收口。','a058-064 a056-red')],
 '实际App/E真实选择继续、W2原取消收口（A056同一缺陷）及完整Native未验。')
C('A065','FAIL','FAIL/FAIL/BLOCKED',[
 S('真实SQLite预算operation绑定实际M14 task/turn、模型sample及controlled receipt tokens111/estimate22/charged33；无真实供应商thread usage/币种。','a065-local'),
 S('同一原receipt重复可幂等，但其权威fixture实际改变originalDigest/tokens111→222/charge11→44后，实际budget.settle直接返回旧settled且无冲突信号/事件，formal“异值冲突待核”失败。','a065-local a065-red','FAIL'),
 S('真实独立unknown原操作amount=null、estimate.unknown=true，不作为0，原known estimate与真实账单字段区分；unknown operation计入回合。','a065-local','PASS'),
 S('实际 get summary精确已知/估算/unknown与每原operation，no default hard；没有App E与真实thread cumulative usage去重。','a065-local')],
 '异值冲突实际产品业务红；真实provider/cumulative thread/实际App E均缺。',red={'predicate':'同源重复精确一次，异值实际冲突须待核而非普通重复','source':'budget-service.ts settle 先见 settled/cancelled 就直接 return op；不读权威proof不产生diagnostic','observed':'mutated originalDigest,tokens,charged same receipt, result still old settled, event-count unchanged, explicitConflict=false','originalEvidence':'budget-resource'})
C('A066','PARTIAL','PASS/PASS/BLOCKED',[
 S('真实当前BotNativeQualification报告硬金额/估算/所需执行能力（no qualified supplier），本地budget policy明确 hard amount，无真实兑现能力；实际原admission blocked。','base-qualification a055-066','PASS'),
 S('硬金额未核时真实no Run、0 budget/slot/queue，另一Work不受影响。','a055-066','PASS'),
 S('显式合法user policy修订为可核managed-turn ceiling=1；实际同原pending可被领取，已证not-issued安全释放后下一原执行占用额度，后第三拒。','a055-066','PASS'),
 S('实际原/新预算policy与used/reserved分列，estimate/hard不是默认真实收费保证；真实App与硬费用真实兑现不做。','a055-066 a065-local','PASS')],
 '本地次数型和硬金额拒的U/I通过；真实provider资格/真实App E、支持硬金额正向未验。')
own=[k for k in runs if k!='target']
selected=[x for k in own for x in runs[k]['assertions'] if x['status'] not in ('pending','skipped','todo')]
by=collections.defaultdict(list)
for a in selected:by[(a['file'],a['title'])].append(a['status'])
counts=collections.Counter(x['status'] for x in selected);final=collections.Counter(v[-1] for v in by.values());assert len(selected)==42 and counts=={'passed':37,'failed':5};assert len(by)==40 and final=={'passed':37,'failed':3}
caseCount=collections.Counter(c['status'] for c in cases);assert len(cases)==23 and caseCount=={'PARTIAL':20,'FAIL':3}
observed={}
for k in own:
 obs=[]
 txt=re.sub(r'\x1b\[[0-9;]*m','',(dirs[k]/'output.txt').read_text(errors='replace'))
 for line in txt.splitlines():
  m=re.search(r'(DEV09-[A-Za-z0-9-]+(?:-data|-observed)) (\{.*\}|\[.*\])$',line)
  if m:
   try:obs.append({'marker':m[1],'data':json.loads(m[2])})
   except json.JSONDecodeError:pass
 observed[k]=obs
report={
 'scope':'M17 A044–A066 exactly, DEV09-source frozen. Only authorized private local U/I tests; no actual native provider/S/E, no research substitute, no repeat A020/A024. Explicit product failures unchanged.',
 'time':datetime.datetime.now().astimezone().isoformat(),'environment':platform.platform(),'contract':meta(contract),'manifest':meta(r/'source-manifest.json'),'freezeCheck':meta(r/'freeze-check.json'),'fullSourcePostCheck':meta(r/'source-post-check.json'),'privateFixturePatch':meta(r/'private-test-only.patch'),
 'caseCounts':{'selectedFormalIds':23,'statuses':dict(caseCount),'wholePASS':0,'failedIds':['M17-A056','M17-A060','M17-A065'],'note':'All these cases require E/S in addition to U/I. Even local U/I PASS must not be whole case. Three product reds are local observable exact service behaviors.'},
 'supplementAccounting':{'selectedAttempts':len(selected),'passed':counts['passed'],'failed':counts['failed'],'uniqueAssertions':len(by),'uniqueFinalPassed':final['passed'],'uniqueFinalFailed':final['failed'],'fixtureRedCorrected':2,'actualProductRedIntact':3,'regressionSelectedPassed':24,'newDistinctFormalTests':16,'inherentSkipSelected':0,'filterExcludedNotSkip':True},
 'runs':{k:{'files':runs[k]['files'],'actualResult':runs[k]['result'],'selectedCounts':dict(collections.Counter(a['status'] for a in runs[k]['assertions'] if a['status'] not in ('pending','skipped','todo')))} for k in own},
 'baselineTarget':{'files':runs['target']['files'],'actualResult':runs['target']['result'],'scope':'Existing DEV09 same exact freeze coordinator target; raw 194 green1 red1 skip. Only explicitly named passed test evidence reused; separate rework red original remains; later differently frozen fix not claimed.'},
 'cases':cases,'evidenceRefs':refs,'actualObservedRawReceipts':observed,
 'redArtifacts':{'A065':runs['budget-resource']['files'],'A056-A060':runs['recovery']['files'],'A054InitialFixture':meta(r/'delivery-review/plan-service.test.ts.original'),'A054Diagnosis':meta(r/'delivery-review/fixture-diagnosis.txt'),'A059InitialFixture':meta(r/'three-state-integrity/plan-service.test.ts.original'),'A059Diagnosis':meta(r/'three-state-integrity/fixture-diagnosis.txt'),'oldCoordinatorManagedRework':runs['target']['files']},
 'resourceRelease':{'allOwnRunnersWaited':all(runs[k]['result']['waited'] for k in own),'noOwnTimeouts':all(not runs[k]['result']['timeout'] for k in own),'noSocketsOrFifosInPrivateEvidence':True,'privateTmpRetainedOnlyFixtureCache':True,'note':'All owned node+Git child handles completed; file-DB afterEach closes. All ordinary local fixture scripts and Git repos created under private TMP; no actual provider/App/OS crash/PTY. ps earlier sandbox EPERM; do not claim global process-table independent check. No unrelated process touched. Evidence and fixture copies retained, no public ledger/source writes.'}}
jp=r/'formal-dev09-a-results.json';jp.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
md=['# DEV09 独立正式验收 A：M17 A044–A066','',
 '- 原冻结245 overlays +19 approvedAssets 全哈希精确；完整4720 entries，仅1私有测试夹具变化，逐运行精确 fixture SHA均匹配留存版本，无生产改动。',
 '- 独立42选中测试执行回执：37绿5红；40不同测试，最终37绿3真实业务红。两初始fixture红（A054使用旧member revision、A059 runId字段）保留，私有精确修正各单项复验绿。实际业务红不改不重跑。24个同版精准回归全通过；16新增实际本地正式fixture。过滤未选中的旧测试不算跳过。',
 '- 正式23原ID：20部分通过、3失败（A056/A060/A065），整例PASS=0。所有真实 Native、OS、App、E/S前置仍缺，严格不借research或本地替身当整例。',
 '- 关键业务红：A056最终cancel未收口原M14 accepted队列/attempt；A060已证未发行原键+安全证明+显式继续仍released/granted=false；A065同源原usage异值变更被当普通幂等返回、无冲突待核。详见JSON原精确回执及原测试红。',
 '- 实际Git均为本次私有仓库，2/4/8压力只实际SQLite局部，未达真实60s Native场景、无容量/收费承诺。A059新owner三态实际SQLite，不是SIGKILL。','',
 '## 逐正式ID及实际判据','']
for c in cases:
 md.append('### '+c['id']+' '+c['scenario']+' · '+c['status']+' · '+' / '.join(k+':'+v for k,v in c['layerStatus'].items()))
 md+=['原预期：'+c['expected'],'']
 for st in c['stepResults']:md.append('- '+st['originalStep']+' — **'+st['state']+'**：'+st['actual']+('（证据键 '+', '.join(st['evidenceRefs'])+'）' if st['evidenceRefs'] else ''))
 md+=['缺项：'+c['remaining'],'']
md+=['## 原始证据与资源释放','']
for k,p in dirs.items():md.append(f"- {k}: {p}；stdout SHA256 {h(p/'output.txt')}；vitest SHA256 {h(p/'vitest.json')}。")
md+=['- 原业务红A065：budget-resource 原日志/JSON；A056/A060：recovery 原日志/JSON。所有失败断言、原观察值、实际IDs与原因在JSON。',
 '- 原夹具红/诊断两组均保留；所有 command.json 带原执行夹具hash且与源留存逐项核验。',
 '- source-post-check.json/private-test-only.patch 证明无生产改动。所有自身runner/私有Git子命令已退出等待，测试DB afterEach关闭。本地文件证据保留，无socket/FIFO。ps sandbox限制如实说明，无日常进程/真实账号/Native/App/外网或公共账访问。','']
mp=r/'formal-dev09-a-results.md';mp.write_text('\n'.join(md))
print('JSON',jp,h(jp),'MD',mp,h(mp),'cases',caseCount,'own',len(selected),counts,'final',final)
