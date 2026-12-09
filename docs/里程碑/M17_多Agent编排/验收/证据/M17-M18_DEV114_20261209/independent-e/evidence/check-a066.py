"""Read-only proof of A066 layer equivalence. No app, network, credentials or DB."""
import hashlib,json,pathlib,sys,re,collections,subprocess
p=pathlib.Path(sys.argv[1]); repo=pathlib.Path(sys.argv[2]); root=pathlib.Path(sys.argv[3])
live=pathlib.Path('/private/tmp/willyou-dev114-estimate.Wtk80j/live-v2')
def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def shas(s):return hashlib.sha256(s.encode()).hexdigest()
def read(f):return json.loads(f.read_text())
def project(x,keys):return {k:x[k] for k in keys}
def pin(f):return {'path':str(f),'sha256':sha(f),'bytes':f.stat().st_size}
ev=repo/'docs/里程碑/M17_多Agent编排/验收/证据'
cf=ev.parent/'测试用例.md'; lf=ev.parent/'执行与缺陷记录.md'
a=[l for l in cf.read_text().splitlines() if l.startswith('| M17-A066 ')][0]
l=[l for l in lf.read_text().splitlines() if l.startswith('| M17-A066 ')][0]
cc=[t.strip() for t in a.split('|')]; ll=[t.strip() for t in l.split('|')]
assert cc[3]=='U/I/E' and ll[3]=='部分'
assert cc[4]=='F8 一实际只报客户端估算的配置，另一有实际可兑现派发次数型规则'
f8=[l for l in cf.read_text().splitlines() if l.startswith('| F8 ')][0]
contract={'file':pin(cf),'ledger':pin(lf),'id':cc[1],'layers':cc[3],'fixture':cc[4],
 'steps':cc[5],'expected':cc[6],'f8':f8,'recordedPreviousGap':ll[5]}

d74=ev/'M17-M18_DEV74_20261208'; er=read(d74/'actual-e1/result.json'); ec=read(d74/'actual-e1/independent-postclose.json')
assert er['allFiveActualObservationsPassed'] and er['localBudgetDiagnosticE'] and not er['fullA066']
assert len(er['steps'])==5 and all(s['state']=='observed-pass' for s in er['steps'])
assert ec['driverLocalDiagnosticE'] and ec['protectedExact'] and ec['priorWorkEventsExact']
assert ec['protectedTableCount']==65 and all(v==0 for v in ec['all15SafetyCountersZero'].values())
hard=er['steps'][1]['details']; count=er['steps'][3]['details']
assert hard['check']['state']=='blocked' and count['check']['state']=='verified'
for r in (hard,count):
 assert r['receipt']['state']=='rejected' and r['receipt']['run'] is None
 assert r['rawReceipt']['workRunId'] is None and r['rawReceipt']['rejectReason']=='preflight-blocked' and r['noConfirmControl']
a=er['steps'][0]['details']['budget']; b=er['steps'][2]['details']['budget']
policy_a=json.loads(a['actualPolicy']['policy_json']); policy_b=json.loads(b['actualPolicy']['policy_json'])
assert policy_a=={'maxManagedTurns':None,'estimateLimit':None,'hardMoneyLimit':{'currency':'USD','maxMicros':1000000}}
assert policy_b=={'maxManagedTurns':2,'estimateLimit':None,'hardMoneyLimit':None}
for x in (a,b):assert x['actualPolicy']['actor_ref']=='local-user' and x['saved']['usedManagedTurns']==1 and x['saved']['reservedManagedTurns']==0
assert er['postclose']['protectedTablesExact']
e74={'result':pin(d74/'actual-e1/result.json'),'independentClosed':pin(d74/'actual-e1/independent-postclose.json'),
 'sourceInput':pin(d74/'source-input.json'),'packageInput':pin(d74/'package-input.json'),'readme':pin(d74/'README.md'),
 'originalUI5':[project(x,['id','label','state']) for x in er['steps']],
 'hardActualUI':{'actualLocalUserPolicy':policy_a,'actualBudgetCheck':hard['check'],'rejected':True,'noRun':True,'noConfirmControl':True,
                 'priorUsedManagedTurns':a['saved']['usedManagedTurns'],'priorReservedManagedTurns':a['saved']['reservedManagedTurns'],'hardSummary':a['saved']['hard']},
 'countActualUI':{'actualLocalUserPolicy':policy_b,'actualBudgetCheck':count['check'],'rejectedOtherGates':True,'noRun':True,'noConfirmControl':True,
                  'priorUsedManagedTurns':b['saved']['usedManagedTurns'],'priorReservedManagedTurns':b['saved']['reservedManagedTurns']},
 'scope':'Actual packaged App; synthetic legitimate legacy default and actual local Work/preflight/budget service. No provider/credential/native qualification. UI controls, storage, true returned checks and history actual, not mock UI.',
 'closed':{'normalExit':ec['normalExit'],'protectedTablesCount':ec['protectedTableCount'],'protectedExact':ec['protectedExact'],
           'safetyAllZero':ec['all15SafetyCountersZero'],'appInputs':len(er['inputs']),'originalReportRemaining':er['remaining']}}
# Do not copy detailed case identities or any raw results in the projection.
d72=ev/'M17-M18_DEV72_20261208'; finitefile=d72/'actual-I/evidence/A066-I-finite-fulfilled.json'; finite=read(finitefile)
fb=finite['finalBudget']; assert fb['policy']['policy']['maxManagedTurns']==4 and fb['usedManagedTurns']==4 and fb['reservedManagedTurns']==fb['unknownOperations']==0
assert len(fb['operations'])==4 and all(o['state']=='settled' and o['issuedAt'] is not None and o['settledAt'] is not None and o['usage']['outcome']=='issued-terminal' for o in fb['operations'])
assert finite['workState']=='delivered' and finite['originalBudgetRowsUnchanged'] and finite['uniqueWorkRunCount']==1
assert finite['controlledCarrierOnly'] and finite['providerCalls']==0
i72={'evidence':pin(finitefile),'hardOriginalI':pin(d72/'actual-I/evidence/A066-I-hard-rejection.json'),'readme':pin(d72/'README.md'),
 'actualCap':4,'actualIssuedAndSettled':4,'reserved':0,'unknown':0,'controlledCarrierOnly':True,'providerCalls':0,
 'scope':'Real production managed-turn count and original receipts, controlled local carrier; no actual model or charge. Valid count comparison, not provider payment.',
 'workState':finite['workState'],'originalRowsUnchanged':finite['originalBudgetRowsUnchanged'],'uniqueWorkRunCount':finite['uniqueWorkRunCount']}

d76=ev/'M17-M18_DEV76_20261208'; u=read(d76/'actual-final/actual-e1/a065-usage-ui-result.json'); assert u['complete'] and len(u['steps'])==5
assert u['actualProviderCalls']==0 and u['actualNativeModelProcesses']==0 and u['businessMutations']==0
e76={'result':pin(d76/'actual-final/actual-e1/a065-usage-ui-result.json'),'independentClosed':pin(d76/'actual-final/coordinator/independent-closed.json'),'readme':pin(d76/'README.md'),
 'steps':[project(x,['id','state']) for x in u['steps']],'actualNavigationCount':len(u['inputs']),
 'scope':'Real displayed known estimate, token and unknown actual money, using controlled actual SQLite receipts. Not actual provider source.', 'networkCalls':0,'mutations':0}

j=read(live/'driver-safe-result.json'); relay=read(live/'relay-state.json'); physical=read(ev/'M17-M18_DEV114_20261209/actual/physical-close.json')
ph=[x for x in physical['roots'] if x['name']=='live-v2']; assert len(ph)==1; ph=ph[0]
assert j['phase']=='all-observations-complete' and j['actualExternalProvider'] and j['actualModelTerminal']=='completed' and j['actualClientEstimateProven']
assert j['sourceProfileStillExact'] and j['syntheticText'] and not j['actualApp'] and not j['realKeyPresentInWorker']
assert j['profile']['model']==j['init']['model']==j['reply']['model']=='claude-opus-5-5'
assert j['profile']['effort']=='high' and j['profile']['exactProviderModelCheckAvailable'] and not j['profile']['preflightSyntheticProvider']
assert j['profile']['onlyLocalTokenCipherFixture'] and j['init']['toolCount']==j['init']['mcpCount']==j['reply']['toolUses']==j['requests']==0
assert j['rawResult']['subtype']=='success' and not j['rawResult']['isError'] and j['rawResult']['numTurns']==1
est=j['estimate']; rc=est['receipt']; assert est['valid'] and not est['conflicted'] and est['usage']=={'estimateMicros':2104,'tokens':466,'currency':'USD'}
assert j['rawResult']['totalCostUsd']==0.002104
assert rc['taskId']==j['run']['taskId'] and rc['runId']==j['run']['runId'] and rc['bindingId']==j['run']['bindingId'] and rc['generation']==j['run']['generation']
assert rc['turnId']==j['turn']['turnId'] and rc['nativeTurnId']==j['turn']['nativeTurnId']==j['terminal']['nativeTurnId'] and rc['terminalStatus']=='completed'
assert j['run']['originalProfileId']==j['profile']['id']
pb=j['budgetPreflight']
assert pb['actualConfiguredProfileId']==j['profile']['id'] and pb['profileDigest']==j['profile']['currentObservationDigest'] and pb['providerRevision']==j['profile']['providerRevision']
assert pb['budgetCheck']==hard['check'],(pb['budgetCheck'],hard['check'])
assert pb['actualBudgetPolicy']==policy_a and pb['prepareState']==pb['acceptState']=='rejected' and pb['receiptSame']
assert pb['before']==pb['after'] and pb['noNativeBudgetOrWorkIssuance']
assert not pb['actualNativeQualificationIssued'] and pb['qualificationState']=='unverified'
assert pb['before']['bot_work_runs']==pb['before']['bot_execution_attempts']==pb['before']['bot_admissions']==pb['before']['bot_budget_operations']==pb['before']['bot_native_profile_probes']==0
assert relay['closed'] and relay['allRequestsSynthetic'] and relay['upstreamCount']==3 and relay['liveGeneration']==2 and relay['livePing']==1
assert [x['status'] for x in relay['requests']]==[200,400,200] and all(x['complete'] and x['forwarded'] and x['credentialEchoAbsent'] for x in relay['requests'])
assert relay['requests'][-1]['sseMessageStop'] and not relay['requests'][1]['sseMessageStop']
assert ph['relayClosed'] and ph['driverExit']==0 and ph['nativeExit']=={'code':0,'signal':None} and ph['nativePhysicalState']=='stopped'
assert ph['upstreamRequests']==3 and ph['workEmpty'] and ph['quickCheck']=='ok' and ph['activeRuns']==0
i114={'driverSafeResult':pin(live/'driver-safe-result.json'),'safeRelay':pin(live/'relay-state.json'),'coordinatorPhysicalClose':pin(ev/'M17-M18_DEV114_20261209/actual/physical-close.json'),
 'exactProfileIdentityEqualAcrossNativeEstimateAndLaunchBudget':True,'providerRevisionSame':True,
 'configuredTarget':{'model':j['profile']['model'],'effort':j['profile']['effort'],'currentOfferingAvailable':True,'effortMeansConfiguredTarget':True},
 'actualNativeModel':j['init']['model'],'rawTerminal':project(j['rawResult'],['subtype','isError','numTurns','totalCostUsd']),
 'estimateUsage':est['usage'],'actualReceiptBindingAndTurnExact':True,'actualModelComplete':True,'actualChargeEvidence':False,
 'hardPolicy':pb['actualBudgetPolicy'],'exactSameBudgetCheckAsDEV74HardE':True,'actualBudgetCheck':pb['budgetCheck'],
 'prepareState':pb['prepareState'],'acceptState':pb['acceptState'],'sameOriginalReceipt':pb['receiptSame'],
 'before':pb['before'],'after':pb['after'],'zeroNewIssuance':pb['noNativeBudgetOrWorkIssuance'],
 'budgetSummary':pb['budgetSummary'],'actualNewProviderQualification':False,'actualApp':False,'localTokenCipherFixture':True,
 'relayRequests':[project(x,['seq','kind','status','forwarded','complete','sseMessageStop','credentialEchoAbsent']) for x in relay['requests']],
 'workerNativePermissionRequests':j['requests'],'closedFacts':project(ph,['relayClosed','driverExit','nativeExit','nativePhysicalState','upstreamRequests','workEmpty','quickCheck','activeRuns']),
 'limits':'One actual independent ordinary native estimate + real same configured Profile launch preparation/accept blocked. Prior model result is not a formal Work/Attempt metering settlement. Configured effort, not asserted independently executed upstream effort. Local token fixture not actual OS storage, no App or new real qualification.'}

# Freeze proof: all relevant paths pin to their current/old overlay or exact immutable base.
paths=[
 'src/renderer/features/bots/work-group.tsx','src/main/core/bots/control-controller.ts','src/main/core/bots/work-controller.ts',
 'src/main/core/bots/budget-service.ts','src/main/core/bots/native-document-work.ts','src/main/core/bots/native-qualification.ts',
 'src/main/core/bots/m14-budget-authority.ts','src/main/core/bots/launch-service.ts','src/main/core/bots/admission-service.ts',
 'src/shared/bot-admission.ts','src/main/core/bots/plan-service.test.ts','src/renderer/features/bots/bots-workspace.test.tsx'
]
def manifest_pins(name):
 f=root/f'{name}-source-manifest.json'; m=read(f); expected={v['path']:v['sha256'] for v in m['overlay']}
 rows={}
 for path in paths:
  fn=root/f'{name}-source'/path; h=sha(fn); v=expected.get(path); basis='overlay'
  if v is None:
   v=hashlib.sha256(subprocess.check_output(['git','show',m['head']+':'+path],cwd=repo)).hexdigest(); basis='immutable base HEAD'
  assert h==v,(name,path,h,v)
  rows[path]={'sha256':h,'basis':basis}
 return {'manifestSHA256':sha(f),'sources':rows}
mp={n:manifest_pins(n) for n in ('DEV72','DEV76','DEV113')}
assert er['manifestSHA256']==mp['DEV72']['manifestSHA256']
assert j['sourceManifestSha256']==mp['DEV113']['manifestSHA256']
def src(name,path):return (root/f'{name}-source'/path).read_text()
def between(s,a,b):
 x=s.index(a); y=s.index(b,x+len(a));return s[x:y]
ui=paths[0]; old=src('DEV72',ui); mid=src('DEV76',ui); new=src('DEV113',ui)
lb=between(old,'function LaunchPanel(','function PlanQualityContract(')
assert lb==between(mid,'function LaunchPanel(','function PlanQualityContract(')==between(new,'function LaunchPanel(','function PlanQualityContract(')
def budget_editor(s):
 m=re.search(r'^function BudgetEditor\(',s,re.M); assert m
 end=re.search(r'^function \w+\(',s[m.end():],re.M); assert end
 return s[m.start():m.end()+end.start()]
bo,bm,bn=map(budget_editor,(old,mid,new))
extra=between(bn,'    {budget.data.observedUsage&&','    {budget.data.estimate&&')
assert bn.replace(extra,'')==bo
footnote='      <small>只汇总原操作可核的报告用量；Codex 观察累计差额与 SDK 客户端计量不是完整供应商账单。</small>\n'
assert bn.replace(footnote,'')==bm
entry_expr='<BudgetEditor work={work} readOnly={readOnly||work.state===\'cancelled\'}/>'
assert all(entry_expr in s for s in (old,mid,new))
doc=paths[4]; od=src('DEV72',doc); nd=src('DEV113',doc)
inspect_a=between(od,'  private inspectBudget(','  readonly preparation:')
inspect_b=between(nd,'  private inspectBudget(','  readonly preparation:')
assert inspect_a==inspect_b
budget_a=between(od,'  private budget(','  private inspectBudget(')
budget_b=between(nd,'  private budget(','  private inspectBudget(')
strip_est=lambda s:'\n'.join(x for x in s.splitlines() if 'if(p.estimateLimit)' not in x)
assert strip_est(budget_a)==strip_est(budget_b)
qa=src('DEV72',paths[5]); qb=src('DEV113',paths[5])
range_a=between(qa,'    const budget=this.d.budget.getForUser','    if(!context.directory.actual)')
range_b=between(qb,'    const budget=this.d.budget.getForUser','    if(!context.directory.actual)')
assert range_a==range_b
# Exact budget decision clauses in the common wrapper unchanged.
decision_a=between(qa,"    if(overLimit)set(blocked('budget'",'    return botPreflightProofSchema')
decision_b=between(qb,"    if(overLimit)set(blocked('budget'",'    return botPreflightProofSchema')
assert decision_a==decision_b
ba=src('DEV72',paths[3]); bb=src('DEV113',paths[3])
stable_preview_a=between(ba,'  preview(rawInput:BotAdmissionRequest)','  reserve(rawInput:BotAdmissionRequest)')
assert stable_preview_a==between(bb,'  preview(rawInput:BotAdmissionRequest)','  reserve(rawInput:BotAdmissionRequest)')
reserve_and_release_a=ba[ba.index('  reserve(rawInput:BotAdmissionRequest)'):]
reserve_and_release_b=bb[bb.index('  reserve(rawInput:BotAdmissionRequest)'):]
assert reserve_and_release_a==reserve_and_release_b
# savePolicy and getForUser may have optional return summary addition; verify exact actual controller lines and mutation logic.
ca=src('DEV72',paths[1]); cb=src('DEV113',paths[1])
control_lines=lambda s:[x for x in s.splitlines() if x.strip().startswith(('budget:','saveBudget:'))]
assert control_lines(ca)==control_lines(cb) and len(control_lines(ca))==2
m14a=src('DEV72',paths[6]); m14b=src('DEV113',paths[6])
authority_lines=lambda s:[x for x in s.splitlines() if x.strip().startswith(('quote(){','verifyHardEnforcement(){'))]
assert authority_lines(m14a)==authority_lines(m14b) and len(authority_lines(m14a))==2
for path in paths[2],paths[7],paths[8]:assert src('DEV72',path)==src('DEV113',path)

reg=ev/'M17-M18_DEV113_20261209/regression/result.json'; rg=read(reg); rsum=read(ev/'M17-M18_DEV113_20261209/regression/summary.json')
assert rg['numFailedTests']==0 and rsum['sourceManifestSha256']==mp['DEV113']['manifestSHA256']
linked=[]
for rr in rg['testResults']:
 name=pathlib.Path(rr['name']).name
 if name not in {'plan-service.test.ts','bots-workspace.test.tsx'}:continue
 assert rr['status']=='passed'
 ar=rr['assertionResults']; selected=[x for x in ar if 'A066' in x.get('fullName','') or 'work-level managed-turn limit' in x.get('fullName','') or 'estimated and in-flight amounts' in x.get('fullName','')]
 linked.append({'file':name,'suiteStatus':rr['status'],'assertionCount':len(ar),'relevantTests':[{'name':a['fullName'],'status':a['status']} for a in selected]})
assert len(linked)==2 and all(a['status']=='passed' for r in linked for a in r['relevantTests']) and sum('A066:' in a['name'] for r in linked for a in r['relevantTests'])>=3
continuity={'frozenSourcePins':mp,
 'groupsExact':{
  'LaunchPanel_72_76_113':shas(lb),'BudgetEditor_72_after_remove_only_display_addition_from_113':shas(bo),
  'BudgetEditor_76_after_remove_one_explanatory_footnote_from_113':shas(bm),
  'nativeDocumentInspectBudget':shas(inspect_a),'nativeDocumentBudget_except_estimate_error_explanation':shas(strip_est(budget_a)),
  'commonBudgetFactBeforeProfileSpecificChecks':shas(range_a),'commonBudgetDecisions':shas(decision_a),
  'BudgetServicePreview':shas(stable_preview_a),'BudgetServiceReserveOnward':shas(reserve_and_release_a),
  'budgetControlIPC':shas('\n'.join(control_lines(ca))),'M14AuthorityQuoteHardNo':shas('\n'.join(authority_lines(m14a)))},
 'additiveUIChanges':'DEV76 adds observational known-estimate/actual-charge/token panel and prior Attempt display; DEV113 adds one clarifying footnote to BudgetEditor. All original controls, budget save policy/units/reason and original LaunchPanel check rendering exact. WorkOverview invokes same BudgetEditor with same readOnly condition; other new cards separate.',
 'budgetScopeChanges':'NativeDocumentWork changed estimate-limit error explanatory text; hard, count, unknown and inspect budget unchanged. BudgetService added report usage/conflict aggregation; reserve/admission actual count and hard no unaffected; M14 quote/verify no actual hard-money assurance unchanged.',
 'sameEntireFiles':['work-controller.ts','launch-service.ts','admission-service.ts'],
 'currentActualRegression':{'result':pin(reg),'summary':pin(ev/'M17-M18_DEV113_20261209/regression/summary.json'),'passed':rg['numPassedTests'],'failed':rg['numFailedTests'],'relevantSuites':linked}}
whole={'scope':'Independent read-only adjudication of formal A066 U/I/E using exact original contract and existing actual layer evidence. No new App, model, credentials, network, DB or source changes.',
 'contract':contract,'DEV74_actualE':e74,'DEV72_actualCountI':i72,'DEV76_actualUsageDisplayE':e76,'DEV114_actualSameProfileI':i114,'continuity':continuity,
 'adjudication':{'recommendFullA066':True,'requiresAnotherSameProfileEByOriginalText':False,
                 'notA065Full':True,'notActualProviderQualification':True,'notOSCredentialPass':True,'reason':'Original negative hard-budget E and independent finite-count E are real UI plus actual product service, not mocks. Same true current Profile I now demonstrates actual client estimate and exact same hard rejection with zero new issuance. Identical relevant UI/host behavior and current regression plus observed usage E establish compositional layer continuity. A2.0 does not specify single physical run or same account for E, and DEV74 explicitly left only true estimate I missing.'}}
out=p/'evidence/a066-adjudication.json'; out.write_text(json.dumps(whole,ensure_ascii=False,indent=2)+'\n')
print('A066 review proof:',sha(out),'all source and equivalent checks exact')
