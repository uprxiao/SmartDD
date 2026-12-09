from pathlib import Path
import os,sys,subprocess,json,time,signal,hashlib,tempfile,shlex
D=Path(__file__).resolve().parent;src=D/'source';root=D.parent.parent;node='/Users/liubu/.local/bin/node';assert Path(node).is_file()
sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest();manifest=json.loads((root/'DEV27-source-manifest.json').read_text());test='src/main/core/bots/plan-service.test.ts';orig=(root/'DEV27-source'/test).read_bytes();tail=(D/'physical-a060-tail.ts').read_bytes();assert (src/test).read_bytes()==orig+tail
assert all(sha(src/x['path'])==x['sha256'] for x in manifest['overlay']+manifest['approvedAssets'] if x['path']!=test)
public=D/'evidence';public.mkdir(exist_ok=False);records=[]
for mode in ('before','authorized','dispatch'):
 case=public/mode;case.mkdir();priv=D/('private-'+mode);priv.mkdir();tmp=Path(tempfile.mkdtemp(prefix='wy60'+mode+'-',dir='/private/tmp'));(case/'tmp-location.txt').write_text(str(tmp)+'\n')
 for n in ['home','cache','config','data']:(priv/n).mkdir()
 marker=case/'committed-marker.json'; successor=case/'successor-marker.json';env={'HOME':str(priv/'home'),'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','TMPDIR':str(tmp),'XDG_CACHE_HOME':str(priv/'cache'),'XDG_CONFIG_HOME':str(priv/'config'),'XDG_DATA_HOME':str(priv/'data'),'LANG':'en_US.UTF-8','WY_A060_MARKER':str(marker),'WY_A060_SUCCESSOR':str(successor),'WY_A060_DRAIN':str(case/'owned-process-after.json')}
 def cmd(title,output):return [node,'scripts/run-tests.mjs',test,'--pool=forks','--maxWorkers=1','--reporter=verbose','--reporter=json','--outputFile.json='+str(output),'-t',title]
 cutcmd=cmd('A060 physical '+mode+' commit barrier',case/'cut-vitest.json'); (case/'cut-command.txt').write_text(shlex.join(cutcmd)+'\n')
 with (case/'cut-output.txt').open('wb') as log:
  p=subprocess.Popen(cutcmd,cwd=src,env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True)
  deadline=time.monotonic()+25
  obs=None
  while time.monotonic()<deadline and p.poll() is None:
   if marker.is_file():
    try:obs=json.loads(marker.read_text());break
    except (OSError,json.JSONDecodeError):pass
   time.sleep(.04)
  if obs is None:
   try:p.wait(timeout=12)
   except subprocess.TimeoutExpired:
    # Do not send unverified group signals; the fixture has a bounded barrier.
    p.wait(timeout=45)
   (case/'cut-exit').write_text(str(p.returncode)+'\n');raise RuntimeError('no committed exact cut marker: '+mode)
  pid=obs['pid'];assert pid>1 and pid!=os.getpid() and Path(obs['dbPath']).is_relative_to(tmp),obs
  chain=[];seen=set();current=pid
  while current>1 and current not in seen:
   seen.add(current);result=subprocess.run(['/bin/ps','-ww','-p',str(current),'-o','pid=,ppid=,pgid=,command='],capture_output=True,text=True,check=True).stdout.strip();assert result
   parts=result.split(None,3);assert int(parts[0])==current and int(parts[2])==p.pid,(result,p.pid);chain.append(result)
   if current==p.pid:break
   current=int(parts[1])
  assert current==p.pid and obs['ppid']==int(chain[0].split()[1]) and 'Electron' in chain[0] and 'vitest' in ' '.join(chain),chain
  (case/'owned-process-before.json').write_text(json.dumps({'runnerPid':p.pid,'exactWorkerPid':pid,'markerSha':sha(marker),'descendantChain':chain,'privateDb':obs['dbPath'],'actualNoResponseYet':True,'action':'SIGKILL exact owned Vitest Electron worker only'},indent=2)+'\n')
  os.kill(pid,signal.SIGKILL)
  p.wait(timeout=55)
  absent=subprocess.run(['/bin/ps','-ww','-p',str(pid),'-o','pid=,ppid=,pgid=,command='],capture_output=True,text=True);assert not absent.stdout.strip() and p.returncode!=0,(absent.stdout,p.returncode)
  (case/'cut-exit').write_text(str(p.returncode)+'\n');(case/'owned-process-after.json').write_text(json.dumps({'exactWorkerPid':pid,'psExit':absent.returncode,'psEmpty':True,'runnerExit':p.returncode,'expectedKilledWorkerError':True},indent=2)+'\n')
 nextcmd=cmd('A060 actual successor private host recovers',case/'successor-vitest.json');(case/'successor-command.txt').write_text(shlex.join(nextcmd)+'\n')
 with (case/'successor-output.txt').open('wb') as log:
  nextp=subprocess.run(nextcmd,cwd=src,env=env,stdout=log,stderr=subprocess.STDOUT,timeout=60)
 (case/'successor-exit').write_text(str(nextp.returncode)+'\n')
 if nextp.returncode:raise RuntimeError('successor test failed '+mode)
 s=json.loads(successor.read_text());assert s['previousPid']==pid and s['successorPid']!=pid and s['originalReceiptPreserved'] and s['sameBusinessIdentities'];check=subprocess.run(['/bin/ps','-ww','-p',str(s['successorPid']),'-o','pid=,ppid=,pgid=,command='],capture_output=True,text=True);assert not check.stdout.strip();
 records.append({'mode':mode,'oldPID':pid,'oldOwnedWorkerActuallyTerminated':True,'newPID':s['successorPid'],'newWorkerExited':True,'physicalDb':s['physical'],'markerSHA':sha(marker),'successorSHA':sha(successor),'receiptPreserved':True,'recovery':s['recovery'],'nativeQualification':'controlled fixture, no genuine provider or actual in-flight driver drain'})
 assert all(sha(src/x['path'])==x['sha256'] for x in manifest['overlay']+manifest['approvedAssets'] if x['path']!=test)
(public/'physical-host-cuts.json').write_text(json.dumps({'sourceManifestSHA':sha(root/'DEV27-source-manifest.json'),'testTailSHA':sha(D/'physical-a060-tail.ts'),'sameExactProduction':True,'physicalAdmissionCuts':records,'boundary':'Actual host worker cuts around claim/native issue authorization/dispatch journal; only controlled adapter, not actual native send or provider. Before-cut controlled explicit continuation separately; issued/dispatch still held.'},indent=2)+'\n')
print(json.dumps(records,indent=2))
