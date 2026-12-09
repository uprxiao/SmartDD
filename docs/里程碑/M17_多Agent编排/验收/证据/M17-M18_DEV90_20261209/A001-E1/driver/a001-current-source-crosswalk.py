# Read-only current and archived contract crosswalk. No application, listener, DB, or model.
from pathlib import Path
import json,hashlib
R=Path('/private/tmp/willyou-bot-development.g3HVpS');S=R/'DEV87-source';GS=R/'DEV87-green-source';W=Path('/Users/liubu/hx/4.uprxiao/SmartDD');V=W/'docs/里程碑/M17_多Agent编排/验收/证据'
H=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest(); rd=lambda p:json.loads(p.read_text())
M=R/'DEV87-source-manifest.json';m=rd(M); assert H(M)=='581abaa461b219bffcc139e7cf57ae3e64af7bf68a4488c67a5e43ab13c6eb95'; entries=m['overlay']+m['approvedAssets'];assert len(entries)==363
for x in entries:assert H(S/x['path'])==x['sha256'],x['path']
# The shared M14 services are used by the currently frozen Bot runtime; this is source evidence, not actual managed native authorization.
paths=['src/main/core/agent/wiring.ts','src/main/core/agent/delegation-service.ts','src/main/core/agent/agent-task-service.ts','src/main/core/agent/agent-run-service.ts','src/main/core/bots/work-runtime.ts','src/main/core/bots/host-tools.ts','src/renderer/lib/layout/workspace.tsx','src/renderer/lib/layout/sidebar-projects.tsx','src/renderer/features/bots/library.tsx']
checks={}
for rel,tokens in {paths[0]:['const delegations = new DelegationService({ store, runs, tasks','tasks.attachBusiness(requests)'],paths[4]:['tasks:AgentTaskService;delegations:DelegationService','this.d.tasks.kick','this.d.runs.runForTask'],paths[6]:["'nav-bots'","'nav-apps'","'nav-settings'"],paths[7]:['data-testid="sidebar-project-team"']}.items():
 lines=(S/rel).read_text().splitlines();checks[rel]={tok:[i+1 for i,l in enumerate(lines) if tok in l] for tok in tokens};assert all(checks[rel].values()),rel
# Verify exact current production source equivalence to prior current full regression snapshot, including test paths if present.
prod={p:{'frozenSHA256':H(S/p),'regressionSourceSHA256':H(GS/p)} for p in paths};assert all(x['frozenSHA256']==x['regressionSourceSHA256'] for x in prod.values())
q=R/'DEV87-green/regression.json';g=rd(q);assert g['success'] and g['numPassedTests']==560 and g['numPendingTests']==2 and g['numFailedTests']==0
relevant={}
for t in g['testResults']:
 rel='src/'+t['name'].split('/src/')[-1]; name=Path(rel).name
 if name not in ['agent-run-service.test.ts','agent-task-service.test.ts','delegation-service.test.ts','wiring.test.ts','bots-workspace.test.tsx','configuration-service.test.ts']:continue
 a=t['assertionResults'];assert not any(z['status']=='failed' for z in a);relevant[rel]={'testSHA256':H(GS/rel),'passed':sum(z['status']=='passed' for z in a),'nonpassingNotCounted':sum(z['status']!='passed' for z in a),'scope':'current related regression only, not case whole pass'}
for r in ['src/main/core/agent/delegation-service.test.ts','src/main/core/agent/agent-task-service.test.ts']:assert r in relevant
prior=[]
for rel,key,ids in [('M17-M18_DEV07_20261207/retest/A/formal-a-fixes-results.json','cases',['M17-A001']),('M17-M18_DEV12_20261208/DEV12-A-verify/formal-dev12-a-results.json','formalCases',['M17-A001']),('M17-M18_DEV07_20261207/initial/B/coverage-final.json','cases',['M18-B001'])]:
 p=V/rel;r=rd(p);v=[x for x in r[key] if x.get('id') in ids];assert len(v)==len(ids);prior.append({'evidenceRelative':rel,'sha256':H(p),'originalRows':v})
print(json.dumps({'status':'current source and U/I archive correlation only; no whole-case change','sourceManifestSHA256':H(M),'sourceEntries':363,'sharedM14CurrentSource':prod,'sharedSourceReadOnlyChecks':checks,'currentRegression':{'evidenceSHA256':H(q),'allPassed':560,'allSkipped':2,'failed':0,'relevant':relevant},'earlierOriginalCaseEvidence':prior,'managedReferenceOnly':[{'relative':n,'sha256':H(V/n)} for n in ['M17-M18_DEV41_20261208/README.md','M17-M18_DEV41a_20261208/README.md']],'boundary':'Current actual App ordinary workflow is still required; no new native provider, autonomous reasoning, managed Work acceptance, security permission or formal case counted by this file.'},ensure_ascii=False,indent=2))
