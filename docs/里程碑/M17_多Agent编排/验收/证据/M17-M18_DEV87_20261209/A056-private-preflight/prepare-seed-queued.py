#!/usr/bin/env python3
"""Prepare only a brand new safe A056 E-precondition source, never execute it."""
import argparse,hashlib,json,pathlib,subprocess,sys,re
P=pathlib.Path(__file__).resolve().parent
p=argparse.ArgumentParser();p.add_argument('--source',required=True);p.add_argument('--manifest',required=True);p.add_argument('--manifest-sha',required=True);a=p.parse_args()
D=pathlib.Path(subprocess.check_output([sys.executable,str(P/'prepare-replay-alnum.py'),'--source',a.source,'--manifest',a.manifest,'--manifest-sha',a.manifest_sha],text=True).strip()); assert not (D/'userData').exists()
fixture=D/'fixture.test.ts';s=fixture.read_text();main="it('A056 actual owned private Work queue cancel before issue;";assert s.count(main)==1;s=s.split(main)[0]
# E seed's blocker leader legitimately ended before its author, so consume
# the already queued actual result instead of fabricating an additional lead
# turn. Ordinary independent Work still completes its original formal turn.
old=" await f.finish(x.lead,'Only consume original fixed safe author result.');const notice=await waitNoticeAndRead(f,x.lead,'result-'+settled.agent_attempt_id);"
new=""" const parent=f.runs.runForTask(x.lead),parentTurn=parent?.turnId?f.store.turn(parent.turnId):null,expectedNotification='result-'+settled.agent_attempt_id;
 if(parentTurn?.client_input_id==='bot-first:'+x.runId)await f.finish(x.lead,'Only consume original fixed safe author result.');
 else if(parentTurn&&parentTurn.client_input_id!==expectedNotification)throw Error('unexpected original active coordinator turn; no extra turn created');
 const notice=await waitNoticeAndRead(f,x.lead,expectedNotification);"""
assert s.count(old)==1;s=s.replace(old,new);s+='\n'+(P/'seed-tail-queued.ts').read_text()
fixture.write_text(s);(D/'source/src/main/core/bots/a056-dev80-private.test.ts').write_text(s)
p2=D/'source-input.json';m=json.loads(p2.read_text());m['mode']='E-precondition-only';m['originalAssertionUnchanged']=False;m['noCancelExecutedInSeed']=True;m['seedFixtureSHA256']=hashlib.sha256(fixture.read_bytes()).hexdigest();m['onlyBusinessSeedTailAndActualOriginalLeadTerminalHandling']=True;p2.write_text(json.dumps(m,indent=2)+'\n');assert not (D/'userData').exists();print(D)
