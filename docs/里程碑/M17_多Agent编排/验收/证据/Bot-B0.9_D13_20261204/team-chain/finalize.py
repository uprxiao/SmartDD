"""Finalize native experiment; no model calls. Preserve original first-result / red tests separately, minimal evidence and hashes. Clean only owned stopped private experiment directories."""
import json,hashlib,os,subprocess,base64,shutil
from pathlib import Path
root=Path('/tmp/d13-team-chain')
def load(p):return json.loads(p.read_text())
def sha(b):return hashlib.sha256(b).hexdigest()
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
phases=[root,root/'memory-probe',root/'supplement',root/'root-cause']
cleanup=[]
redactions=[]
for p in phases:
 e=p/'evidence'
 if not (e/'result.json').exists():continue
 j=load(e/'result.json')
 groups=[]
 for x in j.get('allNativeProcesses',[]):
  g=x.get('groupAfter',{}); groups.append({'pid':x.get('pid'),'groupState':g.get('state'),'processes':g.get('processes',[]),'exit':x.get('exit'),'nativeCleanupReceipt':True})
 for t in e.glob('*-native-trace.json'):
  a=load(t)
  for row in a:
   proc=row.get('process',{});g=proc.get('groupAfter',{})
   groups.append({'pid':proc.get('pid'),'groupState':g.get('state'),'processes':g.get('processes',[]),'exit':row.get('exit'),'nativeCleanupReceipt':True})
   if row.get('stdout') is not None:
    row['stdoutOmitted']='Raw sanitized stream omitted; byte length and pre-omission stdoutSHA256Redacted retained; parsed minimal native records in separate *-native.json'
    row['stdout']=None;redactions.append(str(t.relative_to(root)))
  dump(t,a)
 # Remove AGY thought text from archive while preserving real event shapes and derived commitment.
 for f in e.glob('*-native.json'):
  data=load(f);count=0
  for ev in data:
   m=ev.get('message')
   if isinstance(m,dict):
    update=m.get('params',{}).get('update',{})
    if update.get('sessionUpdate')=='agent_thought_chunk' and isinstance(update.get('content'),dict):
     txt=update['content'].pop('text',None)
     if txt:
      update['content']['textOmittedSHA256']=sha(txt.encode());update['content']['textOmittedLength']=len(txt);count+=1
  if count:dump(f,data);redactions.append(str(f.relative_to(root))+':phase-safe thought omit')
 stopped=bool(groups) and all(x['groupState']=='stopped' and not x['processes'] for x in groups)
 removed=False
 if stopped and (p/'runtime').is_dir():
  shutil.rmtree(p/'runtime');(p/'runtime').mkdir(mode=0o700);removed=True
 cleanup.append({'phase':p.name,'verifiedOwnedGroupsStopped':stopped,'privateRuntimeRemoved':removed,'groups':groups})
dump(root/'cleanup-all.json',cleanup)
dump(root/'sanitization.json',{'rawStreamThoughtTextRemoved':redactions,'nativeToolReceiptsAndTerminalAndOutputRetained':True})
# Entire evidence set only, no runtime/pycache. Keys from environment checked against preserved files without printing values.
secrets=[os.getenv(k,'') for k in ['RJMODEL_API_KEY','DEEPSEEK_API_KEY','GEMINI_API_KEY']]
variants=set(v.encode() for v in secrets if v)
variants|={base64.b64encode(v) for v in list(variants)}
files=[]
for p in root.rglob('*'):
 if p.is_file() and not 'runtime' in p.relative_to(root).parts and not '__pycache__' in p.relative_to(root).parts and not p.name in ['manifest.sha256','secret-scan.json']:
  files.append(p)
matches=[str(p.relative_to(root)) for p in files if any(v in p.read_bytes() for v in variants)]
dump(root/'secret-scan.json',{'passed':not matches,'filesScanned':len(files),'secretVariantsScanned':len(variants),'matchingPaths':matches,'secretValuesWritten':False})
assert not matches,'secret scan failed'
files.append(root/'secret-scan.json')
(root/'manifest.sha256').write_text(''.join(sha(p.read_bytes())+'  '+str(p.relative_to(root))+'\n' for p in sorted(files)))
print(json.dumps({'phases':len(cleanup),'verifiedGroups':sum(len(x['groups']) for x in cleanup if x['verifiedOwnedGroupsStopped']),'allCleanup':all(x['privateRuntimeRemoved'] for x in cleanup),'files':len(files),'secretScanPassed':not matches},ensure_ascii=False))
