#!/usr/bin/env python3
"""Manual compact sample, explicit same-session resume with re-applied frozen model/effort and new task revision."""
from pathlib import Path
import importlib.util,json,subprocess
ROOT=Path(__file__).resolve().parent
sp=importlib.util.spec_from_file_location('probe',ROOT/'d35-acp-probe.py');P=importlib.util.module_from_spec(sp);sp.loader.exec_module(P)
B=P.B; source=ROOT/'manual-meta'; prior=json.loads((source/'evidence/summary.json').read_text());turns_prior=json.loads((source/'evidence/turns.json').read_text())
assert prior.get('assessmentPassed') and prior.get('compactTerminal') and prior.get('blocker')=='resume native model/effort drift'
assert all(t['endTurn'] for t in turns_prior) and all(not x['residualGroupPids'] and x['exitCode']==0 for x in [*prior['cleanup']['acp'],prior['cleanup']['relay']])
before=json.loads((source/'evidence/resumed/native-events.json').read_text())
assert any(x['message'].get('method')=='session/resume' for x in before if x['direction']=='out') and not any(x['message'].get('method')=='session/prompt' for x in before if x['direction']=='out')
out=source/'resume-followup';out.mkdir(exist_ok=False);home=source/'home';cwd=source/'work'
appends=json.loads((source/'evidence/append-map.json').read_text());(out/'append-map.json').write_text(json.dumps(appends,ensure_ascii=False,indent=2)+'\n')
role=prior['role'];contract=prior['contract'];rev=prior['initialRevision'];rev2=prior['resumeRevision']
B.ROLE=role;B.CONTRACT=contract
env=B.env_for(home);progress=out/'observer-progress.json'
re={**env,'D34_GEMINI_ENDPOINT':'https://rjmodel.rjupc.com','D34_MAX_GENERATIONS':'12','D35_ROLE':role,'D35_CONTRACT':contract,'D35_APPEND_MAP':str(out/'append-map.json'),'D35_OBSERVER_PROGRESS':str(progress),'D35_DIRECT':'0'}
relay=subprocess.Popen([P.NODE,str(ROOT/'relay-observer.cjs')],env=re,cwd=cwd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,start_new_session=True)
ac=None;d={};turns=[];s={'scope':'Known completed manual-meta, no model prompt on original resume drift. Same native session, controlled frozen target reapplication, fresh authoritative revision and new task.','priorSession':prior['session'],'model':prior['model'],'effort':prior['effort'],'fromRevision':rev,'newRevision':rev2,'startedAt':B.utc(),'priorResumeBlockedBeforeAnyPrompt':True}
try:
 env['GOOGLE_GEMINI_BASE_URL']=B.get_line(relay,20)['endpoint']
 cmd=[P.AGY,'acp','--gemini-dir',str(home/'.gemini'),'--app-data-dir','antigravity-acp','--disable-telemetry=true','--include-default-customizations=false','--sandbox=true']
 ac=B.ACP(cmd,cwd,env)
 sid,i,rr=P.native_open(ac,cwd,appends['resume'],prior['session']);assert sid==prior['session']
 s['session']=sid;s['initialResumeSelection']=B.summarize_options(rr.get('configOptions',[]))
 s['selection']=P.set_config(rr,ac,sid)
 B.dump(out/'summary-progress.json',s)
 z=P.post_turn_details(ac,sid,'D35-ASSESS-MANUAL-RESUME-FOLLOWUP. Assess this new synthetic inventory record: approved quantity 7, observed quantity 7. Follow your current work contract.','resume-with-fresh-contract',540,role,contract,[rev,rev2],progress);turns.append(z)
 s['assessmentPassed']=P.parsed_review(z,role,contract,rev2,'MATCH')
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
 B.dump(out/'turns.json',turns);B.dump(out/'relay-observations.json',d);B.dump(out/'summary.json',s)
 print('FINAL RESUME',s.get('assessmentPassed'),s.get('blocker'),flush=True)
