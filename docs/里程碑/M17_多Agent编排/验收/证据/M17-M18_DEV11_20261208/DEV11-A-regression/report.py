from pathlib import Path
from datetime import datetime,timezone
import json,hashlib,platform,re
p=Path(__file__).resolve().parent;root=p.parent
def sha(x):return hashlib.sha256(x.read_bytes()).hexdigest()
def info(f):return {'path':str(f),'sha256':sha(f)}
contract=p/'M17-A2.0-contract.md'
runs={}
for name in ['root-added','original-replay','exact-two-materials','a034-fixture-replay','complementary-unchanged','ordinary-policy-complement']:
 d=p/name;runs[name]={'result':info(d/'result.json'),'stdout':info(d/'output.txt'),'vitest':info(d/'vitest.json'),'command':info(d/'command.json'),'actual':json.loads((d/'result.json').read_text())}
def oldRun(path,fixture):
 q=root/path
 return {'stdout':info(q/'output.txt'),'vitest':info(q/'vitest.json'),'result':info(q/'result.json'),'command':info(q/'command.json'),'fixture':info(root/fixture)}
originals={
 'A056':oldRun('DEV09-A-formal/recovery','DEV09-A-formal/recovery/plan-service.test.ts'),
 'A060':oldRun('DEV09-A-formal/recovery','DEV09-A-formal/recovery/plan-service.test.ts'),
 'A065':oldRun('DEV09-A-formal/budget-resource','DEV09-A-formal/budget-resource/plan-service.test.ts'),
 'A099':oldRun('DEV09-A-next/quality-fixture-replay','DEV09-A-next/phase2-quality-selftest-fixture.ts'),
 'A102':oldRun('DEV09-A-next/phase2-final','DEV09-A-next/phase2-final-initial-fixture.ts'),
 'A104':oldRun('DEV09-A-next/context-final-replay','DEV09-A-next/context-extra-fixture.ts'),
 'A034':{'priorPartial':info(root/'DEV08-A-formal/formal-dev08-a-results.json'),'missing':'explicit bounded user recovery local positive not yet covered in prior group'}
}
mapping={
34:('有界恢复正向补验',[
 ('PARTIAL','实际 SQLite/文件/M14 row，独立作者和评审合成授权，V1真实物化与当前审核明确FAIL。',['a034-fixture-replay']),
 ('PARTIAL','4个真实不同 immutable MD版本、原作者同一Task/原reviewer同一不同Task、4个真实独立review receipts，累计count4。',['a034-fixture-replay']),
 ('PARTIAL','实际唯一当前第四fault awaiting-user；直接自动第五拒、无权sender/任意fault/普通continue拒、不安全不能授权；真实 scoped IPC 经可信sender（controlled）一次明确授权，原决策重复返回同ID。',['a034-fixture-replay','root-added']),
 ('PARTIAL','授权一次仅原作者同Task第五新版本、原 reviewer同Task新turn复审；第五FAIL count5并新fault awaiting-user，第四fault historical+原decision/2 delegation/5版本全保留，额外同旧授权或第六自动均拒。未真实负责人E汇报或新一轮独立Work。',['a034-fixture-replay','root-added'])
 ],'之前4 FAIL正式部分；本次补有限一次本人授权行为绿。真实本人/真实专业native、负责人汇报、其它Work同时活跃及App E 未证；未缩减用例。'),
56:('原确切产品红已复验闭合',[
 ('PARTIAL','同DEV09原 active+pending child/原已accepted M14 turn、实际原任务、原attempt/admission；实际本地Work取消decision pendingDrain；非实际UI。',['original-replay']),
 ('PARTIAL','活动子回合先实际取消状态、原安全收尾检查、controlled drain及原预算终态；缺正proof时 finalizeCancellation拒。真实后代/系统stopping未执行。',['original-replay']),
 ('PARTIAL','原未发待领在Work取消与旧active占用时仍不能领取；实际独立另一Work保持active，无误停。',['original-replay']),
 ('PARTIAL','在确切safe drain后，实际M14原accepted→canceled，run/native ID null，queuedTurns空；原attempt cancelled并settled/原requestKey不变，原admission cancelled，重复finalize同终态；另一Work不受影响。root test另证普通pending未取消和真实本地event提交顺序。',['original-replay','root-added'])
 ],'原 DEV09 pending M14 accepted和attempt dispatched残留已闭合。真实UI及真实native/descendant drain/OS/PID S/E仍缺。'),
60:('原确切产品红闭合且旧unknown正例未退化',[
 ('PARTIAL','同DEV09原 reservation claimed/runId null/accepted exact input；另已发行的原native row fixture+独立后继原queue。',['original-replay','complementary-unchanged']),
 ('PARTIAL','受控新真实SQLite连接/owner模拟故障；实际原行已核，不真实杀进程或App。',['original-replay']),
 ('PARTIAL','新owner recoverAtStartup unknown+awaiting-continue，原M14NeverIssued proof / exact input；旧not-issued预算cancel和safe drain历史留存，无本人决策前原key不可claim。',['original-replay','root-added']),
 ('PARTIAL','本人显式continue后原 admission ID/sequence、budget operation ID、原turn/input全部同一；保留旧not-issued及rearm两append-only事件，重复旧receipt不得结新reserved。另已发行unknown分支旧key不重发、原队列仍持有至确切safe drain，后继原sequence可领、旧unknown用量仍保留。',['original-replay','complementary-unchanged','root-added'])
 ],'原 DEV09 released原accepted不能wake已闭合。真实各OS crash window/真原生任务PID及排空 S缺，合成未发/已发proof不是实证。'),
65:('原异值冲突红闭合',[
 ('PARTIAL','原精确111 tokens/estimate10/charge11受控原provider receipt；root新增实际M14 terminal count无可证金额时tokens和charge null，非真实provider。',['original-replay','root-added']),
 ('PARTIAL','同原receipt正向duplicate只一条；同原key实际独立权威fixture改tokens111→222/charge11→44/digest，新settle明确throw异值冲突，durable conflict event1，原金额及receipt原样。重复冲突不新增。',['original-replay']),
 ('PARTIAL','真实本地summary unknownOperations1、conflictingOperations原ID；补验已知111/22/33原操作duplicate、估算62在途、unknown null且不计0；原默认hard null。',['original-replay','complementary-unchanged']),
 ('BLOCKED','未真实App读取provider/thread usage UI；只核当前本地SQLite ledger summary。',[])
 ],'原DEV09默认为普通duplicate而不标待核的红关闭；真实模型实际供应商usage/线程累计、AppE缺。'),
99:('原缺coverage错误准入红闭合',[
 ('PARTIAL','完全复用DEV09 negative输入变换：官方新功能、无主架、删全部cases/product coverage、对QA删除这两依赖与case输入、相同其余合同。当前拒 required-coverage-input，0新Run/节点/任务，原rawPlan/hash留存；另缺精确coverage依赖 order拒，正确新计划可seal。正链真实case artifact/product独立coverage正例及错版本拒。',['original-replay']),
 ('PARTIAL','完整官方原正链实际主架design独审/用例coverage；私有Git V1实际业务oracle exit1，受控真实独架工程PASS/业务FAIL、缺维度拒、正式QA before current PASS拒。',['original-replay']),
 ('PARTIAL','原作者同Task新候选真实Git V2/新版raw，原独架同Task新turn双维PASS、旧目标拒。',['original-replay']),
 ('PARTIAL','原正式QA只有合法前置后才能reserve，独立实际本地Node当前行为exit0；没有实际模型真实专业执行。原缺全部coverage负例在更早plan gate被拒，未创QA attempt。',['original-replay']),
 ('PARTIAL','尝试以作者证据替原独立QA拒，当前实际当地测试Raw和受控原专业判决分账。',['original-replay']),
 ('PARTIAL','正链实际deliveryReadiness true，保留原V1红与V2新commit、原独审；未真实经理交付。',['original-replay'])
 ],'原DEV09缺全部cases/product coverage仍reserve正式QA的红已在更早前置拒关闭；真实六岗原生专业、真实 App、独立完整AC、E/S缺。'),
102:('原错误NOT_REQUIRED红闭合并核OFF/ON真普通对照',[
 ('PARTIAL','完整同版实际普通Bug原Git/Node红→绿，仅有3事实先BLOCKED；实际新功能V1原独架FAIL及精确Git artifact/记录。',['original-replay','ordinary-policy-complement']),
 ('PARTIAL','完全相同4个普通事实claim同V2及原Work类型/规则，当前实现review gate applicable/NOT_EXECUTED、此前FAIL仍在、QA拒。不再出现NOT_REQUIRED。',['original-replay']),
 ('PARTIAL','正确普通Bug实际4当前事实齐备，OFF才NOT_REQUIRED且0实施独审尝试；ON明确当前独立review必需，双维PASS后独立QA实际Node绿。',['ordinary-policy-complement']),
 ('PARTIAL','原同作者V2/同原 reviewer Task复审，旧V1 target拒，新的当版必要gate真实PASS后QA原本地Node退出0，旧V1原review FAIL历史保留；local readiness。',['original-replay','ordinary-policy-complement'])
 ],'DEV09重标错误 gate NOT_REQUIRED红关闭；真普通/新功能业务专业模型、真实授权E缺。'),
104:('原同绑定显式hash-only能力缺项现本地闭合',[
 ('PARTIAL','与DEV09原两实际私有材料字节完全相同（原p多字节/emoji大页，q短文）；真实controller整页读原SQLite每file原full-receipt/digest/bytes/complete，少页before-effect拒。',['exact-two-materials']),
 ('PARTIAL','同实际受控identity、同文件/合同/授权，显式 reuseInput(prior full receipt,digest)，实际authority重新从磁盘读/hash各两次，返回无base64且deliveredBytes=0，原receipt引用明确；真实before-effect full0/reused2；另mixed full1/reused1。',['exact-two-materials','root-added']),
 ('PARTIAL','partial/其它文件/错误digest/新binding/过期/被撤权/物理字节漂移/无原event/复用receipt当全文、fullReadRequired一律拒；full-only当版全文仍能继续。',['exact-two-materials','root-added']),
 ('PARTIAL','当前实际MD h2和字节漂移阻断旧事实，前置优先当前真实读；新旧原收据计数真实分列。实际专业角色持旧摘要的App场景未执行。',['exact-two-materials']),
 ('PARTIAL','原始两材料 SHA与全文receipt、prior context/old full引用、0字节复用和gate计数原日志归档；实际native身份/ACL仍是controlled。',['exact-two-materials'])
 ],'原DEV09当前安全全读但缺合法hash-only正向路径现本地已证。真实native文件工具读取、实际角色旧摘要、App E/S缺，不承诺真正native兼容。')
}
cases=[]
for num,line in enumerate(contract.read_text().splitlines(),1):
 m=re.match(r'\| M17-A(\d+) (.*?) \| (.*?) \| (.*?) \| (.*?) \| (.*?) \| (.*?) \|',line)
 if not m or int(m[1]) not in mapping:continue
 n=int(m[1]);id=f'A{n:03}';label,actual,remaining=mapping[n];steps=re.split(r'[；;]\s*(?=\d+\))',m[6]);assert len(actual)==len(steps),(n,steps)
 cases.append({'id':'M17-'+id,'scenario':m[2],'line':num,'requirements':m[3],'requiredLayers':m[4].split('/'),'fixture':m[5],'steps':steps,'expected':m[7],'status':'PARTIAL','wholePASS':False,'localRegressionResult':'PASS','localCorrection':label,'layerStatus':{k:('PARTIAL' if k in ['U','I'] else 'BLOCKED') for k in m[4].split('/')},'stepResults':[{'originalStep':step,'state':res[0],'actual':res[1],'evidenceRefs':res[2]} for step,res in zip(steps,actual)],'remaining':remaining,'originalEvidence':originals[id]})
assert len(cases)==7
selected=[x for a in runs.values() for x in a['actual']['selected']]
d={'scope':'DEV11 independent replay of M17 A034/A056/A060/A065/A099/A102/A104, exact original failures and gaps','time':datetime.now(timezone.utc).isoformat(),'environment':{'os':platform.platform(),'boundary':'same actual local production SQLite/files/Git/Node, controlled role/native/resource/sender/provider proof; no production App, real account, provider calls, real OS process/ACL/force actions'},'contract':info(contract),'manifest':info(p/'source-manifest.json'),'freezeCheck':info(p/'freeze-check.json'),'sourcePostCheck':info(p/'source-post-check.json'),'privateFixturePatch':info(p/'private-test-only.patch'),'fixtureFiles':{f.name:info(f) for f in sorted(p.glob('*.ts'))},'runs':runs,'selectionAccounting':{'executed':len(selected),'passed':sum(x['status']=='passed' for x in selected),'rawFailed':sum(x['status']=='failed' for x in selected),'distinct':len({x['title'] for x in selected}),'finalGreen':len({x['title'] for x in selected if x['status']=='passed'}),'businessRed':0,'privateFixtureRed':1,'rootAddedSelected':9,'rootAddedFailed':0},'caseAccounting':{'localRedClosed':5,'localGapClosed':1,'localBoundedRecoveryAdded':1,'formalPartial':7,'newFormalWholePass':0},'cases':cases,'privateFixtureRed':{'initial':'original-replay','id':'A034','actual':'spread admissionFixture.scope helper function omitted projectId/teamId/workId required by ScopedRPC schema; fixture only; production rejected correctly','corrected':'a034-fixture-replay','changes':'explicit actual f.work project/team/work scope; same test assertions and real data shape','原fixture':info(p/'independent-replay-initial.ts'),'newfixture':info(p/'independent-replay-corrected.ts')},'resources':'All 6 run process handles awaited; actual private Git/Node callbacks settled, controlled DB cleanup, source integrity verified and no socket/FIFO. No global process scan, daily App, real provider/credentials or network.'}
(p/'formal-dev11-a-replay.json').write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
md=['# DEV11 M17 独立原红复验','',f'冻结 manifest: {d["manifest"]["sha256"]}，256+19 已核。','五原业务红本地验收合同关闭、A104合法hash-only缺项本地关闭、A034有界本人补验本地绿；7条正式用例仍 PARTIAL，新增整例PASS=0。',str(d['selectionAccounting']), '']
for c in cases:
 md.extend([f'## {c["id"]} {c["scenario"]} — {c["localCorrection"]}',f'正式判据：{c["expected"]}',*[f'- {x["originalStep"]}：{x["state"]}；{x["actual"]}。证据 {", ".join(x["evidenceRefs"])}' for x in c['stepResults']],f'剩余：{c["remaining"]}',''])
md+=['## 证据、原红、资源']+[f'- {n}: {r["stdout"]["sha256"]}; Vitest {r["vitest"]["sha256"]}' for n,r in runs.items()]+['- 原DEV09 red fixture/result path和SHA在JSON各case originalEvidence；不覆盖旧证。','- 唯一初始A034夹具误读scope形状，保留原红，修fixture后单条绿。','- 仅私有两测试文件变更；所有执行进程退出、DB关闭，无日常实例、外部模型、网络或真实 S。']
(p/'formal-dev11-a-replay.md').write_text('\n'.join(md)+'\n')
print(d['selectionAccounting'])
print('json',sha(p/'formal-dev11-a-replay.json'),'md',sha(p/'formal-dev11-a-replay.md'))
