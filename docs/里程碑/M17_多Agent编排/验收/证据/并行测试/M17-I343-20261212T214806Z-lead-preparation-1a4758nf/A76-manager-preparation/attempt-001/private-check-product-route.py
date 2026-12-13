from hashlib import sha256
from json import loads,dumps
from pathlib import Path

root=Path('/private/tmp/willyou-lead-preparation.1a4758nf')
bundle=Path('/private/tmp/willyou-ordered-base-build.4czt_dhr')
assert Path(__file__).resolve().parent==root
digest=lambda p:sha256(p.read_bytes()).hexdigest()
assert digest(bundle/'package-verification.json')=='79b3d51dfe88da820eec883bd5f8454e3bf31534f05cb7885df4af0fdc6e7741'
assert digest(bundle/'inputs.json')=='ca23525e4f3153d4b0c6b109ad8a702edf34b3826c1dc77b220c997dec89b0a3'
manifest=loads((bundle/'inputs.json').read_text())
main='src/main/core/bots/'
ui='src/renderer/features/bots/'
files={}
def check(category,file,fragment):
 path=bundle/'source'/file
 assert digest(path)==manifest[file]
 text=path.read_text()
 assert text.count(fragment)==1,(category,file,fragment)
 line=text[:text.index(fragment)].count('\n')+1
 files.setdefault(category,[]).append({'source':file,'line':line,'sha256':manifest[file]})
check('B020 user chooses goal',ui+'group-messages.tsx',"const input:Input=mode==='goal'?")
check('B020 new goal focuses original Work',ui+'group-messages.tsx',"if(v.kind==='goal'&&v.workId)onWork(v.workId)")
check('B020 original Q no business tools',main+'host-tools.ts',"普通群问答只允许读取本次原问题，不允许执行或开放其他宿主能力")
check('B020 ordinary Q original physical acceptance',main+'group-service.ts',"const result=this.conversations?.accept(row.id);")
check('B020 goal creates exact source and attachment draft',main+'group-service.ts',"clientRequestId:'group-goal:'+d.requestId,directoryId:d.directoryId")
check('B020 each goal routes original L preparation',main+'group-service.ts',"status=row.kind==='goal'?this.preparation.start(scope)")
check('B020 ordinary sidebar filters actual hidden tasks','src/renderer/core/agent-tasks-store.ts',"!task.scheduleOwned&&!task.managedHidden")
check('A002 B021 can keep original L',main+'preparation-service.ts',"this.host.actors.register({projectId:scope.projectId,teamId:scope.teamId,workId:scope.workId,instanceId:lead.id")
check('A002 B021 original scope is not changed by group reply',main+'preparation-service.ts',"if(old&&(old.source_kind!=='user'||JSON.parse(old.input_ref).text!==text))throw new Error('原群消息键已用于其他输入');")
check('A002 B021 only manager is accepted by context',main+'context-runtime.ts',"if((frozen?.team.leadInstanceId??team.leadInstanceId)!==actor.memberId)")
check('A002 B021 frozen pre-confirmation mutating action list',main+'native-document-work.ts',"if(actor.phase==='preparation')return actor.nodeKey===null&&action==='submit-plan';")
check('A002 B021 existing dispatch depends on formal Run',main+'host-tools.ts',"function resolveCurrentAttemptRequest")
check('A002 B021 candidate validation only rejects unconfirmed',main+'plan-service.ts',"requirement-unconfirmed")
check('A002 B021 requirement revision available to user only',main+'work-controller.ts',"reviseRequirement:(event")
check('A002 B021 artifact pane no preparation service',ui+'work-group.tsx',"queryFn:()=>rpc.botExecution.artifacts(runScope(work)),enabled:!!work.run")
# A result is recorded as a source finding. This script does not run any host tools.
print(dumps({'group':'M17-I343','analysis':'A76 exact frozen production source path continuity',
 'B020':'actual ordinary question and independent goal lanes implemented','A002B021':'manager-only draft context is implemented; no independently authorized PM preparation task or draft artifact path',
 'facts':files,'appStarted':False,'sqliteUsed':False,'networkRequests':0,'providerCalls':0},ensure_ascii=False,indent=2))
