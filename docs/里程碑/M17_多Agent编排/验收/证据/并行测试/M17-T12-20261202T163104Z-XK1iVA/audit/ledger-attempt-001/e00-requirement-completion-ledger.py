#!/usr/bin/env python3
"""Generate a requirement-level evidence boundary ledger for the review baseline.

The evidence paths/observations are reviewer-selected actual artifacts, not
algorithmic claims that their content proves real production qualification.
"""
import argparse,hashlib,json,shutil
from pathlib import Path
def read(p):return json.loads(p.read_text())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
a=argparse.ArgumentParser()
for n in ('repo','root','out','integrity'):a.add_argument('--'+n,type=Path,required=True)
a=a.parse_args();repo=a.repo.resolve(strict=True);root=a.root.resolve(strict=True);out=a.out.resolve()
assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and out!=root and not out.exists()
out.mkdir();integrity=read(a.integrity);assert not integrity['issues'] and len(integrity['requirementToAcceptance'])==19
d=repo/'docs/里程碑/M17_多Agent编排';ev=d/'验收/证据';par=ev/'并行测试'
sources={
'P04':('验收/证据/P0.4/result.json','P0.4 P/U synthetic prototype only'),
'C5':('验收/证据/并行测试/M17-T07-20261202T153201Z-vJAG3H/M17-T07-CONFIG/attempt-005/result.json','actual SQLite candidate config; not product Team/Definition'),
'X6':('验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/integrated/attempt-003/checks.json','actual host services + candidate domain and fixture Worker/drain'),
'W4':('验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-WORKFLOW/attempt-005/result.json','real Git/test and deterministic offline candidate workers/review'),
'L2':('验收/证据/并行测试/M17-T04-20261202T140041Z-uSYA2E/M17-T04-LIFECYCLE/attempt-004/result.json','actual legacy service/native protocol fixture lifecycle, not live model approval'),
'M3':('验收/证据/并行测试/M17-T05-20261202T141336Z-vLEsko/M17-T05-MIGRATION/attempt-002/result.json','real old migration candidate, not final production migration'),
'G8':('验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/git/attempt-004/checks.json','real local Git and legacy services + candidate common FIFO, fixture native'),
'T8':('验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/terminal/result.json','actual PTY group vs general session counterexample'),
'J8':('验收/证据/并行测试/M17-T10-20261202T160722Z-oTfJ1l/combined/attempt-010/checks.json','merged private candidate and real projection/registry/Git/PTY, not production'),
'N6':('验收/证据/并行测试/M17-T08-20261202T154745Z-aZbpoK/native/permission-attempt-003/result.json','actual native Codex command API direct policy, not model tool action'),
'Live4':('验收/证据/并行测试/M17-T06-20261202T151924Z-yo5afw/M17-T06-LIVE/native-receipt-summary.json','actual 2 model sessions+AGY unknown, not code review or attested physical identity'),
'Pack9':('验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/native/attempt-002/result.json','actual 4 role catalogs/empty threads and plugin metadata only'),
'Deps9':('验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/native/disposition-attempt-004/result.json','raw candidate not qualified; dependency/action/explicit invocation audit'),
'Auth9':('验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/native/identity-attempt-002/result.json','native schema/real previous receipts and synthetic authority; actual strict=0'),
'Reg9':('验收/证据/并行测试/M17-T11-20261202T161938Z-cEjQck/regression/result.json','existing original tests on merged private source; no full product wiring')
}
actual={}
for k,(rel,boundary) in sources.items():
 p=d/rel;assert p.is_file() and p.resolve().is_relative_to(d.resolve());j=read(p)
 # Explicitly capture check IDs and outcomes if present, not bulk raw content.
 checks=j if isinstance(j,list) else j.get('checks',[])
 facts=[dict(id=x.get('id'),status=x.get('status',x.get('passed',x.get('outcome')))) for x in checks]
 actual[k]={'path':rel,'sha256':sha(p),'boundary':boundary,'observedChecks':facts}
rows={
'R01':(['P04'],'prototype-reviewed-locally','actual official template/entry and installed App navigation; P0.4 user review unresolved'),
'R02':(['P04','C5','X6','Reg9'],'candidate-feasibility','production graph/IPC host-exclusive engine and complete legacy/non-workflow behavior'),
'R03':(['P04','C5','X6','Auth9'],'candidate-feasibility','actual team/role/Profile resolution and frozen revisions in product, actual configured members and user selection'),
'R04':(['L2','Auth9','X6'],'partial-preflight-authorization','real user approval and native/host request binding across actual workflow, final D04 hard policy'),
'R05':(['X6','J8','G8'],'candidate-feasibility','production durable workflow/attempt dispatch and exact resource admission, actual actor lifecycle'),
'R06':(['N6','G8','T8','J8'],'negative-boundary-and-candidate','actual model tool permission, same-version workspace scope and full ordinary native/session proof; D04'),
'R07':(['Live4','Auth9'],'actual-strict-unproved','actual code reviewer session(s) and trustworthy canonical physical-model identity for strict definitions; no auto downgrade'),
'R08':(['W4','X6','Auth9'],'candidate-feasibility','actual independent review and actual production Evidence/Gate; confirmed retry/rework and budget'),
'R09':(['L2','G8','J8','T8','M3'],'negative-boundary-and-candidate','production app process/actor restart, unknown terminal and all resource release/retention, product D04'),
'R10':(['P04','X6'],'prototype-reviewed-locally','actual packaged workflow UI, IPC and persistent history/queue/evidence display'),
'R11':(['X6','L2','Reg9'],'candidate-feasibility','actual independent host entry, trusted approval and effect receipt, production UI; Bot/ZenTao excluded'),
'R12':(['Pack9','Deps9'],'raw-skill-not-qualified','final source/notice/host adapter selection, whole-tree and actual model consumption in allowed role; native discovery not execution'),
'R13':(['W4','X6','N6'],'real-test-candidate','actual complete project/packaged App acceptance startup, business paths, failures/persistence/cleanup'),
'R14':(['P04','W4','Deps9'],'candidate-feasibility','actual delivery summary and scoped retrospective without automatic history/config/rules changes'),
'R15':(['W4','Live4','Auth9'],'real-model-closed-loop-unexecuted','actual single and multi/dependent Ticket research/implementation/test/review plus delivery, additional model/time authorization D05 and product App'),
'R16':([],'intentionally-deferred','out of R0.3 initial scope; A13/E06 intentionally not executed'),
'R17':(['P04','C5','M3','Reg9'],'candidate-feasibility','actual product team/template editors, persistence, clone/revision with real profile capabilities and approved migration'),
'R18':(['X6','C5','W4'],'candidate-feasibility','actual product structured Ticket DAG and human confirmation, bounded dispatch/recovery and real model execution'),
'R19':(['W4','X6','G8','J8'],'real-git-candidate','actual product integration worktree and complete resource owner/startup/receipt/cleanup/authorization, real model outcomes')
}
assert set(rows)==set(integrity['requirementToAcceptance'])
ledger=[]
for rid,(ids,status,missing) in rows.items():
 ledger.append({'requirement':rid,'candidateAcceptanceIds':integrity['requirementToAcceptance'][rid],
                'existingEvidence':ids,'preDevelopmentAssessment':status,'unprovedOrMissing':missing,
                'formalStatus':'deferred-not-in-initial-scope' if rid=='R16' else 'not-executed-no-formal-pass'})
dump(out/'result.json',{'scope':'reviewer-selected requirement closure audit; actual evidence artifact bytes and bounded observed result fields. No product qualification or execution.',
 'integritySHA':sha(a.integrity),'requirementBaselineSHA':sha(d/'需求.md'),'acceptanceBaselineSHA':sha(d/'验收/测试用例.md'),
 'evidenceSources':actual,'requirements':ledger,'initialScopeRequirements':18,'deferredRequirements':1,'formalPassed':0,
 'decisionPrerequisites':['D04 conditional vs strict and existing ordinary parallel semantics, general terminal unknown policy, approved permission and operation classes, resource/concurrency/retry/rework/expense/retention defaults, official role/skill review strategy','D05 actual authorized test project/profile/models/platform and extra bounded model calls; no automatic retry of unknown','P0.4 user review, final approved technical contract, explicit formal development authorization, final migration and packaged App acceptance'],
 'actualFullGoalProved':False})
shutil.copyfile(Path(__file__),out/Path(__file__).name)
dump(out/'manifest.json',{'files':[{'path':p.name,'bytes':p.stat().st_size,'sha256':sha(p)} for p in sorted(out.iterdir()) if p.is_file() and p.name!='manifest.json']})
print('19 requirement boundaries audited; 18 in scope, 1 deferred; 0 formal passed, actual goal not proved.')
