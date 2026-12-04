#!/usr/bin/env python3
"""Receipt-only correction of R14 single-role comparison. No RPC, model or subprocess."""
import ast, json, hashlib
from pathlib import Path
E=Path(__file__).resolve().parent; A=E/'attempt-001'
source=(A/'chain.py').read_text(); tree=ast.parse(source)
# Reuse the exact original objective checklist, not a replacement formulation.
func=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='check_quality')
ns={}; exec(compile(ast.Module(body=[func],type_ignores=[]),'<original checklist>','exec'),ns)
check=ns['check_quality']; sha=lambda b:hashlib.sha256(b).hexdigest()
load=lambda p:json.loads(p.read_text())
orig=load(A/'result.json'); rows=orig['stages']; single=rows['single-clarify']; paired=rows['paired-clarify']
assert orig['matchedComparisonError'].startswith('Expecting value') and orig['chainCompleted']
assert single['status']=='completed' and single['terminalStatus']=='completed' and single['process']['cleanupVerified']
# Preserve the failed concatenation; reparse only native phase=final_answer from exact turn receipt.
try:json.loads(single['answer']);raise AssertionError('old parse unexpectedly succeeded')
except json.JSONDecodeError as ex:old_error=str(ex)
terminal=single['terminal']['params']; assert terminal['threadId']==single['thread']['id'] and terminal['turn']['id']==single['turnId']
rpc=load(A/'single-clarify-rpc-redacted.json')
final=[r['message']['params']['item'] for r in rpc if r['direction']=='in' and r['message'].get('method')=='item/completed' and r['message'].get('params',{}).get('threadId')==single['thread']['id'] and r['message'].get('params',{}).get('turnId')==single['turnId'] and r['message'].get('params',{}).get('item',{}).get('type')=='agentMessage' and r['message'].get('params',{}).get('item',{}).get('phase')=='final_answer']
assert len(final)==1
sx=json.loads(final[0]['text']); px=load(E/'artifact'/'paired-output.json')
assert sx['primaryMarker']==(E/'skills/m17-clarify-primary/SKILL.md').read_text().strip().split('Marker: ')[-1] and sx['companionMarker'] is None
sp=(A/'single-clarify-prompt.txt').read_text(); pp=(A/'paired-clarify-prompt.txt').read_text()
assert sp.split('\n',1)[1]==pp.split('\n',1)[1]
assert sp.splitlines()[0]=='$m17-clarify-primary' and pp.splitlines()[0]=='$m17-clarify-primary $m17-domain-companion'
for role in ['m17-clarify-primary','m17-domain-companion']:
 marker=(E/'skills'/role/'SKILL.md').read_text().strip().split('Marker: ')[-1]
 assert marker not in sp and marker not in pp
assert paired['thread']['id']!=single['thread']['id'] and paired['thread']['model']==single['thread']['model']=='gpt-6.1-sol' and paired['thread']['effort']==single['thread']['effort']=='low'
reads=[i for i in single['items'] if i.get('type')=='commandExecution']; assert len(reads)==1 and reads[0]['exitCode']==0 and reads[0]['status']=='completed'
assert reads[0]['commandActions']==[{'type':'read','command':'cat '+str(E/'skills/m17-clarify-primary/SKILL.md'),'name':'SKILL.md','path':str(E/'skills/m17-clarify-primary/SKILL.md')}]
assert sha(reads[0]['aggregatedOutput'].encode())==sha((E/'skills/m17-clarify-primary/SKILL.md').read_bytes())
sq=check(sx);pq=check(px);assert pq==orig['composition']['qualityChecklist']
summary={'status':'observed_passed_candidate','chainCompleteFromOriginalReceipt':True,'originalSummarySHA256':sha((A/'result.json').read_bytes()),'originalParseFailurePreserved':old_error,'offlineReadOfSameNativeFinalItem':True,'nativePromptsAdded':0,'sameModel':True,'sameEffort':True,'sameRequirementSchemaFixture':True,'independentThread':True,'activationOnlyDifference':True,'singlePrimaryMarkerMatches':True,'singleCompanionMarkerAbsent':True,'singleExactActualSkillRead':True,'pairedChecklist':pq,'singleChecklist':sq,'pairedScore':sum(pq.values()),'singleScore':sum(sq.values()),'observedDifferences':[k for k in pq if pq[k]!=sq[k]],'qualityClaim':'one matched observation; no statistical significance or causal/generalized performance guarantee'}
(E/'artifact'/'single-output.json').write_text(json.dumps(sx,ensure_ascii=False,sort_keys=True,separators=(',',':'))+'\n')
(E/'matched-comparison-final-phase-recheck.json').write_text(json.dumps(summary,indent=2)+'\n')
print(json.dumps(summary,indent=2))
