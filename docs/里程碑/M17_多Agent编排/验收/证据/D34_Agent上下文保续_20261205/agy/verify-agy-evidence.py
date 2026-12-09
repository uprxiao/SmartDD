#!/usr/bin/env python3
"""Verify only the sanitized D34 AGY evidence, not raw runtime data."""
import json, hashlib
from pathlib import Path
root=Path(__file__).resolve().parent
def read(p):return json.loads(p.read_text())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
rows=[]
for label in ('run','manual2'):
 env=root/label/'evidence';summary=read(env/'summary.json');turns=read(env/'turns.json');obs=read(env/'relay-observations.json')
 assert summary['targetModel']=='gemini-4-neon' and summary['targetEffort']=='medium'
 sels={x['id']:x['currentValue'] for x in summary['configuredOptions']}
 assert sels['model']=='gemini-4-neon' and sels['thought_level']=='medium'
 assert len(turns)==1 and turns[0]['label']=='warmup' and turns[0]['promptDoesNotRevealStamps']
 assert turns[0]['endTurn'] is False and turns[0]['response'].get('transportError')=='timeout'
 main=[x for x in obs['observations'] if x.get('roleInSystem') and x.get('contractInSystem')]
 aux=[x for x in obs['observations'] if not x.get('roleInSystem')]
 assert main and all(x['systemFieldCount'] and not x['roleInConversation'] and not x['contractInConversation'] for x in main)
 assert all(x.get('httpStatus')==502 for x in main)
 assert obs['credentialMatched'] is True
 assert all(not x.get('residualGroupPids') and x['exitCode']==0 for x in [*summary['cleanup']['acp'],summary['cleanup']['relay']])
 rows.append({'name':label,'nativeBinding':summary['nativeSession'],'nativeModelSelection':sels,'credentialMatch':obs['credentialMatched'],'outcome':'native warmup unknown; no compact or downstream request issued','outboundSystemRoleContractRows':len(main),'roleAndContractAbsentFromChatInMainRows':True,'mainRequestHTTPStatus':[x['httpStatus'] for x in main],'transportErrors':[x.get('transportErrorCode') for x in main if x.get('transportErrorCode')],'auxiliaryUnboundRoleRows':len(aux),'auxiliaryHTTPStatuses':[x.get('httpStatus') for x in aux],'manualCompact':'not-run','autoCompact':'not-run','resume':'not-run','processCleanup':'verified','evidenceSha256':{p.name:sha(p) for p in [env/'summary.json',env/'relay-observations.json',env/'turns.json',env/'first/native-events.json']}})
cli=root/'cli/evidence'; cs=read(cli/'summary.json');events=read(cli/'warmup-events.json');init=next(x for x in events if x.get('event')=='init');result=next(x for x in events if x.get('event')=='result')['result']
assert init['init']['model']=='gemini-4-neon' and init['init']['agent']=='d34-reviewer'
assert result['status']=='ERROR' and result['finished_reason']=='print_timeout'
assert cs['warmup']['cleanup']['residualGroupPids']==[]
rows.append({'name':'cli-independent','nativeBinding':init['conversation_id'],'nativeModel':init['init']['model'],'nativeAgent':init['init']['agent'],'outcome':'native headless warmup terminal error print_timeout; no continuation or replay','nativeExit':cs['warmup']['exitCode'],'resultStatus':result['status'],'finishedReason':result['finished_reason'],'processCleanup':'verified','manualCompact':'not-run','autoCompact':'not-run','resume':'not-run','evidenceSha256':{p.name:sha(p) for p in [cli/'summary.json',cli/'warmup-events.json',cli/'warmup-meta.json']}})
data={'driver':'Antigravity ACP and independent official CLI','localNativeVersion':'1.5.14','offering':'gemini-4-neon','targetEffort':'medium','provider':'existing configured Model Hub','nativeAgentDiscovery':'private isolated global customization d34-reviewer listed by actual agy agents','systemInstructionEvidence':'Two independent ACP samples prove role/contract markers were in candidate main outgoing Gemini systemInstruction and not chat; all these main requests returned local relay 502. This is native injection path evidence, not successful model invocation or upstream receipt. Exact full prompt application and compaction remain unverified. Auxiliary title/other requests lacked role fields and are not counted as business actions.','runs':rows,'decision':'Partial/blocked: select native custom agent mechanism as candidate, but do not approve AGY for managed role until real manual/auto compaction and resume are verified; user-reported separate availability remains independent. No additional probes after three isolated outcomes without new recovery evidence.','officialReferences':['https://antigravity.google/docs/cli/commands/agents','https://antigravity.google/docs/subagents?tab=cli','https://antigravity.google/blog/introducing-custom-agents','https://antigravity.google/docs/commands/compact','https://antigravity.google/docs/changelog?ide=vscode&tab=extensions']}
(root/'summary.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'driver':data['driver'],'outcomes':[r['outcome'] for r in rows],'systemEvidenceRows':[r.get('outboundSystemRoleContractRows') for r in rows],'decision':data['decision']},ensure_ascii=False))
