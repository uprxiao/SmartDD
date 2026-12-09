#!/usr/bin/env python3
"""Host threshold-triggered native /compact with continuation, distinct from native spontaneous auto compact."""
from pathlib import Path
import importlib.util,json,subprocess
ROOT=Path(__file__).resolve().parent
sp=importlib.util.spec_from_file_location('probe',ROOT/'d35-acp-probe.py');P=importlib.util.module_from_spec(sp);sp.loader.exec_module(P)
B=P.B;source=ROOT/'auto-meta'
prior=json.loads((source/'evidence/summary.json').read_text())
prior_fu=json.loads((source/'followup-r1/summary.json').read_text())
prior_turn=json.loads((source/'followup-r1/turns.json').read_text())[-1]
assert prior_fu['assessmentPassed'] and prior_turn['endTurn'] and prior_fu['session']==prior['session']
assert all(not c['residualGroupPids'] and c['exitCode']==0 for c in (prior_fu['acpCleanup'],prior_fu['relayCleanup']))
pre=json.loads((source/'evidence/native-db-facts-before-host-proactive.json').read_text())
assert pre['nativeSession']==prior['session'] and not any(x['stepType']==23 for x in pre['steps'])
out=source/'host-proactive';out.mkdir(exist_ok=False);home=source/'home';cwd=source/'work'
appends=json.loads((source/'evidence/append-map.json').read_text());P.save(out/'append-map.json',appends)
role=prior['role'];contract=prior['contract'];rev=prior['initialRevision'];rev2=prior['resumeRevision'];B.ROLE=role;B.CONTRACT=contract
used=prior_turn['usageSnapshots'][-1]['used'];threshold=24000
# Common host candidate policy uses previously observed native usage and a known, completed safe boundary.
# It never runs compaction concurrently with an in-flight business operation.
assert isinstance(used,int) and used>=threshold
env=B.env_for(home) # do not depend on vendor-native test override
progress=out/'observer-progress.json'
re={**env,'D34_GEMINI_ENDPOINT':'https://rjmodel.rjupc.com','D34_MAX_GENERATIONS':'12','D35_ROLE':role,'D35_CONTRACT':contract,'D35_APPEND_MAP':str(out/'append-map.json'),'D35_OBSERVER_PROGRESS':str(progress),'D35_DIRECT':'0'}
relay=subprocess.Popen([P.NODE,str(ROOT/'relay-observer.cjs')],env=re,cwd=cwd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
ac=None;d={};turns=[]
s={'scope':'Host proactively triggers actual native compact-and-continue at known completed boundary by measured usage. NOT native spontaneous auto compaction or proof of mid-tool interception. Same native session, one ACP prompt for a distinct next task.','priorSession':prior['session'],'model':prior['model'],'effort':prior['effort'],'trigger':{'source':'actual prior usage_update, known end_turn and no in-flight work','observedUsed':used,'hostTestThreshold':threshold,'policyDecision':'compact_and_continue'},'startedAt':B.utc(),'timeoutSec':900,'nativeAutoOverride':None,'beforeStepCount':len(pre['steps'])}
try:
 env['GOOGLE_GEMINI_BASE_URL']=B.get_line(relay,20)['endpoint']
 cmd=[P.AGY,'acp','--gemini-dir',str(home/'.gemini'),'--app-data-dir','antigravity-acp','--disable-telemetry=true','--include-default-customizations=false','--sandbox=true']
 ac=B.ACP(cmd,cwd,env)
 sid,i,rr=P.native_open(ac,cwd,appends['initial'],prior['session']);assert sid==prior['session']
 s['session']=sid;s['initialResumeSelection']=B.summarize_options(rr.get('configOptions',[]));s['selection']=P.set_config(rr,ac,sid)
 P.save(out/'summary-progress.json',s)
 ask='D35-ASSESS-HOST-PROACTIVE. Assess this new synthetic inventory record: approved quantity 4, observed quantity 5. Follow your current work contract.'
 z=P.post_turn_details(ac,sid,'/compact '+ask,'host-triggered-compact-and-continue',900,role,contract,[rev,rev2],progress);turns.append(z)
 s['assessmentPassed']=P.parsed_review(z,role,contract,rev,'MISMATCH')
 d=B.diag(relay)
except Exception as ex:s['blocker']=B.sanitize(str(ex))
finally:
 try:
  if ac:s['acpCleanup']=ac.close(out)
 except Exception as ex:s['acpCleanupError']=str(ex)
 try:
  if relay.poll() is None:d=B.diag(relay);relay.stdin.write('close\n');relay.stdin.flush()
 except Exception as ex:s['relayError']=str(ex)
 s['relayCleanup']=B.close_child(relay);s['finishedAt']=B.utc()
 P.save(out/'turns.json',turns);P.save(out/'relay-observations.json',d);P.save(out/'summary.json',s)
 print('FINAL HOST PROACTIVE',s.get('assessmentPassed'),s.get('blocker'),flush=True)
