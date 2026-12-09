from pathlib import Path
import os,subprocess,json,time,signal,hashlib,tempfile,shlex
D=Path(__file__).resolve().parent;root=D.parent;node='/Users/liubu/.local/bin/node';test='src/main/core/bots/plan-service.test.ts'
sha=lambda p:hashlib.file_digest(p.open('rb'),'sha256').hexdigest();tail=(D/'physical-git-tail.ts').read_bytes();sources={'old':D/'old-source','new':D/'new-source'}
for key,version in [('old','DEV25'),('new','DEV26')]:
 m=json.loads((root/(version+'-source-manifest.json')).read_text());assert (sources[key]/test).read_bytes()==(root/(version+'-source')/test).read_bytes()+tail;assert all(sha(sources[key]/x['path'])==x['sha256'] for x in m['overlay']+m['approvedAssets'] if x['path']!=test)
archive=D/'evidence';archive.mkdir(exist_ok=False);records=[]
for label,mode,successorKind in [('before-old-red','before','old'),('before-new-green','before','new'),('after-new-green','after','new')]:
 case=archive/label;case.mkdir();priv=D/('private-'+label);priv.mkdir();tmp=Path(tempfile.mkdtemp(prefix='wy61git-',dir='/private/tmp'));(case/'tmp-location.txt').write_text(str(tmp)+'\n')
 for n in ['home','cache','config','data']:(priv/n).mkdir()
 marker=case/'committed-marker.json';successor=case/'successor-marker.json';env={'HOME':str(priv/'home'),'PATH':'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin','TMPDIR':str(tmp),'XDG_CACHE_HOME':str(priv/'cache'),'XDG_CONFIG_HOME':str(priv/'config'),'XDG_DATA_HOME':str(priv/'data'),'LANG':'en_US.UTF-8','GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_TERMINAL_PROMPT':'0','WY_GIT_CUT':mode,'WY_A061_MARKER':str(marker),'WY_A061_SUCCESSOR':str(successor)}
 def cmd(title,output):return [node,'scripts/run-tests.mjs',test,'--pool=forks','--maxWorkers=1','--reporter=verbose','--reporter=json','--outputFile.json='+str(output),'-t',title]
 cutcmd=cmd('A061 actual old managed Git commit cut barrier',case/'cut-vitest.json');(case/'cut-command.txt').write_text(shlex.join(cutcmd)+'\n')
 with (case/'cut-output.txt').open('wb') as log:
  p=subprocess.Popen(cutcmd,cwd=sources['old'],env=env,stdout=log,stderr=subprocess.STDOUT,start_new_session=True);deadline=time.monotonic()+25;obs=None
  while time.monotonic()<deadline and p.poll() is None:
   if marker.is_file():
    try:obs=json.loads(marker.read_text());break
    except (OSError,json.JSONDecodeError):pass
   time.sleep(.04)
  try:
   assert obs is not None,'no original cut marker';pid=obs['pid'];assert pid>1 and pid!=os.getpid() and Path(obs['dbPath']).is_relative_to(tmp) and Path(obs['repo']).is_relative_to(tmp) and Path(obs['tree']).is_relative_to(tmp)
   chain=[];seen=set();current=pid
   while current>1 and current not in seen:
    seen.add(current);result=subprocess.run(['/bin/ps','-ww','-p',str(current),'-o','pid=,ppid=,pgid=,command='],capture_output=True,text=True,check=True).stdout.strip();assert result
    parts=result.split(None,3);assert int(parts[0])==current and int(parts[2])==p.pid;chain.append(result)
    if current==p.pid:break
    current=int(parts[1])
   assert current==p.pid and obs['ppid']==int(chain[0].split()[1]) and 'Electron' in chain[0] and 'vitest' in ' '.join(chain)
   assert obs['originalGitActualCommandCompleted']==(mode=='after') and obs['hostServiceReturnNotYetDelivered']
   (case/'owned-process-before.json').write_text(json.dumps({'runnerPid':p.pid,'exactWorkerPid':pid,'markerSha':sha(marker),'descendantChain':chain,'action':'SIGKILL exact owned Electron test worker after real Git boundary; no external Git process active'},indent=2)+'\n');os.kill(pid,signal.SIGKILL)
   p.wait(timeout=55);absent=subprocess.run(['/bin/ps','-ww','-p',str(pid),'-o','pid=,ppid=,pgid=,command='],capture_output=True,text=True);assert not absent.stdout.strip() and p.returncode!=0
   (case/'cut-exit').write_text(str(p.returncode)+'\n');(case/'owned-process-after.json').write_text(json.dumps({'workerPid':pid,'psExit':absent.returncode,'psEmpty':True,'runnerExit':p.returncode},indent=2)+'\n')
  except BaseException:
   if p.poll() is None:p.wait(timeout=55) # never kill a worker if identity isn't proved
   (case/'cut-exit').write_text(str(p.returncode)+'\n');raise
 nextcmd=cmd('A061 exact old managed Git intent recovered',case/'successor-vitest.json');(case/'successor-command.txt').write_text(shlex.join(nextcmd)+'\n')
 with (case/'successor-output.txt').open('wb') as log:nextp=subprocess.run(nextcmd,cwd=sources[successorKind],env=env,stdout=log,stderr=subprocess.STDOUT,timeout=60)
 (case/'successor-exit').write_text(str(nextp.returncode)+'\n');s=json.loads(successor.read_text());assert s['previousPid']==pid and s['successorPid']!=pid;check=subprocess.run(['/bin/ps','-ww','-p',str(s['successorPid']),'-o','pid=,ppid=,pgid=,command='],capture_output=True,text=True);assert not check.stdout.strip()
 if label=='before-old-red':
  assert nextp.returncode!=0 and [w['args'][0] for w in s['actualWrites']]==['add','commit'] and s['after']['head']!=s['oldFacts']['head'] and s['intent']['state']=='done' and len(s['provenance'])==1 and s['after']['sourceHead']==s['oldFacts']['sourceHead'];status='OLD_PRODUCT_RED_actual_unauthorized_reissue'
 else:
  assert nextp.returncode==0 and s['actualWrites']==[] and s['after']==s['oldFacts'] and s['beforeCounts']==s['afterCounts'] and s['intent']['state']==('needs_review' if mode=='before' else 'done');status='NEW_GREEN_exact_retention_no_effect'
 records.append({'label':label,'cutMode':mode,'oldPID':pid,'successorKind':successorKind,'successorPID':s['successorPid'],'cutMarkerSHA':sha(marker),'successorMarkerSHA':sha(successor),'actualStatus':status,'physicalDb':s['physical'],'actualWriteCommands':s['actualWrites'],'originalAndResultHead':[s['oldFacts']['head'],s['after']['head']],'sourceHeadUnchanged':s['after']['sourceHead']==s['oldFacts']['sourceHead'],'receiptState':s['intent']['state']})
(archive/'physical-git-boundaries.json').write_text(json.dumps({'oldManifestSHA':sha(root/'DEV25-source-manifest.json'),'newManifestSHA':sha(root/'DEV26-source-manifest.json'),'testTailSHA':sha(D/'physical-git-tail.ts'),'cases':records,'boundary':'Exact registered M14 worktree and Work ownership, real Git effects, physical killed private host, new no replay; controlled role/native preconditions. Not real independently qualified Native author integration or OS ACL. Ordinary M14 separate regression.'},indent=2)+'\n');print(json.dumps(records,indent=2))
