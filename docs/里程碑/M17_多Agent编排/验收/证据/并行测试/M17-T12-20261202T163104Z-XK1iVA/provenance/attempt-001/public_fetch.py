#!/usr/bin/env python3
"""Public exact commit read-only fetch into private bare repositories. No credential/network retries."""
import argparse,hashlib,json,os,pathlib,subprocess,sys,time,concurrent.futures
from pathlib import Path
TARGETS={
 'pstack':{'url':'https://github.com/backnotprop/pstack','commit':'25abb38559ddbabec563646224d09eff9a250eca'},
 'matt':{'url':'https://github.com/mattpocock/skills.git','commit':'fe3b143d813e0d9f0b22531e4e4c5f239745d643'}
}
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def command(base,argv,trace,timeout=90):
    env={'PATH':'/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(base/'home'),'XDG_CONFIG_HOME':str(base/'home'/'config'),
         'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_TERMINAL_PROMPT':'0','GIT_ASKPASS':'/usr/bin/false',
         'SSH_ASKPASS':'/usr/bin/false','GIT_ALLOW_PROTOCOL':'https','GIT_OPTIONAL_LOCKS':'0','LC_ALL':'C'}
    t=time.monotonic()
    try:
        p=subprocess.run(argv,cwd=base,env=env,capture_output=True,timeout=timeout)
        r={'argv':argv,'cwd':str(base),'exit':p.returncode,'stdout':p.stdout.decode('utf-8','replace'),'stderr':p.stderr.decode('utf-8','replace'),'elapsedSec':round(time.monotonic()-t,3)}
    except subprocess.TimeoutExpired as e:
        r={'argv':argv,'cwd':str(base),'exit':124,'stdout':(e.stdout or b'').decode('utf-8','replace'),'stderr':(e.stderr or b'').decode('utf-8','replace'),'elapsedSec':round(time.monotonic()-t,3),'timeout':timeout}
    trace.append(r);return r
def git(base,repo,trace,*args,timeout=90):
    return command(base,['/usr/bin/git','-c','credential.helper=','-c','core.askPass=/usr/bin/false','-c','http.followRedirects=false','-c','http.lowSpeedLimit=100','-c','http.lowSpeedTime=20','-c','protocol.file.allow=never','--git-dir='+str(repo),*args],trace,timeout)
def fetch_one(which,target,out,runtime):
    base=runtime/which;base.mkdir();(base/'home'/'config').mkdir(parents=True);(base/'empty-template').mkdir();repo=base/'objects.git';trace=[]
    init=command(base,['/usr/bin/git','init','--bare','--template='+str(base/'empty-template'),str(repo)],trace)
    status={'source':which,'publicUrl':target['url'],'requestedCommit':target['commit'],'checkoutPerformed':False,'actualCommit':None,'publicFetchSucceeded':False}
    if init['exit']!=0:status['failure']='private bare init failed'
    else:
        for k,v in [('remote.origin.url',target['url']),('remote.origin.promisor','true'),('remote.origin.partialclonefilter','blob:none')]:
            q=git(base,repo,trace,'config','--local',k,v)
            if q['exit']!=0:status['failure']='private remote metadata configuration failed';break
        else:
            # Exact SHA only; shallow commit/tree, no arbitrary ref, no checkout, no tags.
            r=git(base,repo,trace,'fetch','--no-tags','--depth=1','--filter=blob:none','origin',target['commit'])
            status['fetchExit']=r['exit'];status['publicFetchSucceeded']=r['exit']==0
            if r['exit']==0:
                rev=git(base,repo,trace,'rev-parse','FETCH_HEAD^{commit}')
                fmt=git(base,repo,trace,'rev-parse','--show-object-format')
                status['actualCommit']=rev['stdout'].strip() if rev['exit']==0 else None
                status['objectFormat']=fmt['stdout'].strip() if fmt['exit']==0 else None
                status['exactCommitVerified']=status['actualCommit']==target['commit']
                if not status['exactCommitVerified']:status['failure']='fetched commit did not equal requested SHA'
                else:
                    tree=git(base,repo,trace,'rev-parse','FETCH_HEAD^{tree}')
                    status['treeOid']=tree['stdout'].strip() if tree['exit']==0 else None
            else:status['failure']='public exact SHA fetch failed; no auth/retry'
    dump(out/(which+'-commands.json'),trace)
    dump(out/(which+'-fetch.json'),status)
    return status
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--out',required=True,type=Path);ap.add_argument('--runtime',required=True,type=Path)
    a=ap.parse_args();out=a.out.resolve();runtime=a.runtime.resolve()
    assert str(out).startswith('/private/tmp/m17-') and str(runtime).startswith('/private/tmp/m17-') and out.exists() and runtime.exists()
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as e:
        futures=[e.submit(fetch_one,k,v,out,runtime) for k,v in TARGETS.items()]
        results=[f.result() for f in futures]
    dump(out/'fetch-summary.json',results)
    print(json.dumps(results,ensure_ascii=False,sort_keys=True))
if __name__=='__main__':main()
