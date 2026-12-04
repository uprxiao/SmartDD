#!/usr/bin/env python3
"""Verify exact public Git tree/blob objects of bounded R9 packages without checkout.
Local-only fixture audit if public access failed. No source copying, install, or model.
"""
import argparse,hashlib,json,os,re,subprocess,sys,stat,signal
from urllib.parse import urlsplit,quote
from pathlib import Path
sha=lambda b:hashlib.sha256(b).hexdigest()
def file_sha(p):return sha(p.read_bytes())
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
def objhash(b,kind='blob',fmt='sha1'):return hashlib.new(fmt,f'{kind} {len(b)}\0'.encode()+b).hexdigest()
def safe_bytes(root,rel):
    p=root/rel
    if p.is_symlink() or not p.is_file() or not p.resolve(strict=True).is_relative_to(root):raise ValueError('unsafe bounded source path '+rel)
    return p.read_bytes(),bool(p.stat().st_mode&0o111)
def configured_proxy():
    vals={}
    for n in ('HTTP_PROXY','HTTPS_PROXY','http_proxy','https_proxy'):
        v=os.environ.get(n)
        if not v:continue
        x=urlsplit(v)
        if x.scheme not in ('http','https') or x.hostname not in ('localhost','127.0.0.1','::1') or x.username or x.password:raise RuntimeError('refuse unreviewed proxy')
        vals[n]=v
    for n in ('NO_PROXY','no_proxy'):
        v=os.environ.get(n)
        if v:vals[n]=v
    return vals
def sanitize(t):
    for v in sorted(set(configured_proxy().values()),key=len,reverse=True):
        if len(v)>5:t=t.replace(v,'[REDACTED-PROXY]').replace(quote(v,safe=''),'[REDACTED-PROXY]')
    return t
def env(base,local_only=True):
    return {'PATH':'/usr/bin:/bin:/usr/sbin:/sbin','HOME':str(base/'home'),'XDG_CONFIG_HOME':str(base/'home'/'config'),
       'GIT_CONFIG_NOSYSTEM':'1','GIT_CONFIG_GLOBAL':'/dev/null','GIT_TERMINAL_PROMPT':'0','GIT_ASKPASS':'/usr/bin/false',
       'SSH_ASKPASS':'/usr/bin/false','GIT_ALLOW_PROTOCOL':'' if local_only else 'https','GIT_OPTIONAL_LOCKS':'0','LC_ALL':'C',
       **({'GIT_NO_LAZY_FETCH':'1'} if local_only else configured_proxy())}
def run_git(base,git_dir,trace,args,local_only=True,inp=None,archive_stdout=True,timeout=60):
    if not local_only:raise ValueError('offline re-verification refuses any network')
    argv=['/usr/bin/git','-c','credential.helper=','-c','core.askPass=/usr/bin/false','-c','http.followRedirects=false','-c','http.lowSpeedLimit=100','-c','http.lowSpeedTime=20','-c','protocol.file.allow=never','--git-dir='+str(git_dir),*args]
    p=subprocess.Popen(argv,cwd=base,env=env(base,local_only),stdin=subprocess.PIPE if inp else subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
    signalled=False
    try:
        b,e=p.communicate(input=inp,timeout=timeout);code=p.returncode
    except subprocess.TimeoutExpired:
        if p.poll() is None:
            try:
                if os.getpgid(p.pid)==p.pid:os.killpg(p.pid,signal.SIGTERM);signalled=True
            except ProcessLookupError:pass
        try:b,e=p.communicate(timeout=4)
        except subprocess.TimeoutExpired:
            if p.poll() is None:
                try:
                    if os.getpgid(p.pid)==p.pid:os.killpg(p.pid,signal.SIGKILL);signalled=True
                except ProcessLookupError:pass
            b,e=p.communicate(timeout=4)
        code=124
    trace.append({'argv':argv,'cwd':str(base),'localOnly':local_only,'exit':code,'stdout':sanitize(b.decode('utf-8','replace')) if archive_stdout else None,'stdoutBytes':len(b),'stdoutSHA256':sha(b),'stderr':sanitize(e.decode('utf-8','replace')),'stdinObjectIds':inp.decode().splitlines() if inp else None,'ownGroupSignal':signalled})
    return code,b,e
def parse_tree(b):
    data=[]
    for row in b.split(b'\0'):
        if not row:continue
        meta,path=row.split(b'\t',1);mode,kind,oid=meta.decode().split()
        data.append({'path':path.decode('utf-8'),'mode':mode,'type':kind,'oid':oid})
    return data
def bounded_plan(r9):
    result={}
    for group in ['matt','pstack']:
        root=Path(r9['sources'][group]['sourceRoot']).resolve(strict=True)
        packages={}
        licenses={}
        for kind,m in (('selected',r9['selected']),('reference-only',r9['referenceOnlyPackages'])):
            for name,x in m.items():
                if x['source']!=group:continue
                pp=x['rootRelativePackage'];files={pp+'/'+f['path']:f for f in x['manifest']}
                packages[pp]={'name':name,'scope':kind,'files':files}
                for l in x['licenseAndNoticeChain']:
                    if 'sha256' in l:licenses[l['path']]=l
        result[group]={'root':root,'packages':packages,'licenses':licenses}
    return result
def local_snapshot(group,plan):
    root=plan['root'];files={}
    # Reconfirm precise R9 package directory sets; no source tree-wide discovery.
    for pp,p in plan['packages'].items():
        actual=[]
        for parent,dirs,names in os.walk(root/pp,followlinks=False):
            for d in dirs:
                if (Path(parent)/d).is_symlink():raise ValueError('new symlink directory in bounded package')
            for n in names:
                x=Path(parent)/n
                if x.is_symlink() or not stat.S_ISREG(x.lstat().st_mode):raise ValueError('new special file in bounded package')
                actual.append(x.relative_to(root).as_posix())
        if sorted(actual)!=sorted(p['files']):raise ValueError('R9 bounded package file set drift '+group+':'+pp)
    # Check only explicit candidate ancestors, license/NOTICE names, never other file contents.
    ancestors={root}
    for pp in plan['packages']:
        q=root/pp
        for d in [q,*q.parents]:
            if not d.is_relative_to(root):break
            ancestors.add(d)
    licenses=set()
    for ancestor in ancestors:
        for x in ancestor.iterdir():
            if re.fullmatch(r'(?i)(license|notice|copying|copyright)([._-][a-z0-9._-]+)?',x.name) and (x.is_file() or x.is_symlink()):
                if x.is_symlink():raise ValueError('unverified local license symlink')
                licenses.add(x.relative_to(root).as_posix())
    if licenses!=set(plan['licenses']):raise ValueError('R9 license/notice chain changed')
    for pp,x in plan['packages'].items():
        for rel,r9meta in x['files'].items():
            b,exe=safe_bytes(root,rel)
            if sha(b)!=r9meta['sha256']:raise ValueError('R9 source drift '+group+':'+rel)
            files[rel]={'scope':x['scope'],'package':pp,'localSHA256':sha(b),'localGitBlobSHA1':objhash(b),'bytes':len(b),'localExecutable':exe}
    for rel,r9meta in plan['licenses'].items():
        b,exe=safe_bytes(root,rel);assert sha(b)==r9meta['sha256']
        files[rel]={'scope':'license-or-notice','package':None,'localSHA256':sha(b),'localGitBlobSHA1':objhash(b),'bytes':len(b),'localExecutable':exe}
    return files
def local_matt_git(plan,files,base,out,head):
    trace=[];root=plan['root']
    cmd=['/usr/bin/git','-C',str(root),'rev-parse','--absolute-git-dir']
    q=subprocess.run(cmd,env=env(base),capture_output=True,timeout=10);assert q.returncode==0
    gd=Path(q.stdout.decode().strip()).resolve(strict=True)
    c,b,e=run_git(base,gd,trace,['rev-parse','HEAD']);assert c==0 and b.decode().strip()==head
    c,b,e=run_git(base,gd,trace,['cat-file','commit',head],archive_stdout=False)
    assert c==0 and objhash(b,'commit')==head
    meta=[]
    for pp,p in sorted(plan['packages'].items()):
        c,b,e=run_git(base,gd,trace,['ls-tree','-r','-z','--full-tree',head,'--',pp]);assert c==0
        rows=parse_tree(b);assert sorted(x['path'] for x in rows if x['type']=='blob')==sorted(p['files'])
        meta.extend(rows)
    for rel in sorted(plan['licenses']):
        c,b,e=run_git(base,gd,trace,['ls-tree','-z','--full-tree',head,'--',rel]);assert c==0;meta.extend(parse_tree(b))
    observed=[]
    for x in meta:
        assert x['type']=='blob' and x['path'] in files
        l=files[x['path']];c,b,e=run_git(base,gd,trace,['cat-file','blob',x['oid']],archive_stdout=False);assert c==0
        assert sha(b)==l['localSHA256'] and objhash(b)==x['oid']==l['localGitBlobSHA1']
        observed.append({'path':x['path'],'localPinnedTreeEntry':x,'gitBlobMatchesWorktreeSHA256':True,'gitBlobHashMatches':True})
    assert len(observed)==len(files)
    dump(out/'matt-local-pinned-commands.json',trace)
    return {'head':head,'commitObjectHashVerifiedLocally':True,'boundedAllFilesMatchPinnedLocalBlob':True,'localTreeAndBlobFacts':observed,'independentPublicProvenance':False}
def blocked_observation(base,repo,trace,commit):
    if not repo.exists():return {'privateFetchRuntimeAvailable':False,'actualUpstreamObjectAccepted':False,'note':'offline replay of retained blocked fetch receipt; not renewed public access'}
    a=repo/'FETCH_HEAD';c,b,e=run_git(base,repo,trace,['count-objects','-v'])
    object_counts={}
    if c==0:
        for l in b.decode().splitlines():
            if ': ' in l:
                k,v=l.split(': ',1);object_counts[k]=v
    c,b,e=run_git(base,repo,trace,['for-each-ref','--format=%(refname) %(objectname)'])
    refs_empty=c==0 and not b.strip()
    c,b,e=run_git(base,repo,trace,['rev-parse','--verify',commit+'^{commit}'])
    return {'privateFetchRuntimeAvailable':True,'fetchHeadBytes':a.stat().st_size if a.exists() else None,'objectCounts':object_counts,'refsEmpty':refs_empty,'requestedCommitObjectResolved':c==0,'actualUpstreamObjectAccepted':c==0}
def public_compare(which,pr,rootplan,files,base,out):
    trace=[];repo=base/'objects.git'
    if not pr.get('publicFetchSucceeded') or not pr.get('exactCommitVerified'):
        received=blocked_observation(base,repo,trace,pr['requestedCommit']);dump(out/(which+'-blocked-local-commands.json'),trace)
        return {'actualBlockedRuntimeFacts':received,'source':which,'publicUrl':pr['publicUrl'],'requestedCommit':pr['requestedCommit'],'status':'blocked-public-fetch','publicCommitVerified':False,'publicFileComparisonExecuted':False,'fetchExit':pr.get('fetchExit'),'localFileFacts':[{'path':p,**v} for p,v in sorted(files.items())],'boundary':'No upstream objects accepted; local mirror/git paths remain R9-only. No auth retry.'}
    commit=pr['actualCommit'];fmt=pr['objectFormat']
    c,b,e=run_git(base,repo,trace,['cat-file','commit',commit],archive_stdout=False)
    if c!=0 or objhash(b,'commit',fmt)!=commit:raise ValueError('exact commit object identity mismatch')
    pinned={};package_sets=[]
    for pp,p in sorted(rootplan['packages'].items()):
        c,b,e=run_git(base,repo,trace,['ls-tree','-r','-z','--full-tree',commit,'--',pp])
        if c!=0:raise ValueError('public tree read failed '+pp)
        rows=parse_tree(b);localset=sorted(p['files']);pubset=sorted(r['path'] for r in rows if r['type']=='blob')
        package_sets.append({'scope':p['scope'],'package':pp,'localFileCount':len(localset),'publicFileCount':len(pubset),'exactFileSetMatches':localset==pubset,'missingPublicPaths':sorted(set(localset)-set(pubset)),'extraPublicPaths':sorted(set(pubset)-set(localset)),'otherTreeEntries':[r for r in rows if r['type']!='blob']})
        pinned.update((r['path'],r) for r in rows)
    # Exact known license/NOTICE names, plus metadata-only scan of the explicit ancestor
    # directories. Do not archive unrelated tree names or read their contents.
    ancestors={'.'}
    for pp in rootplan['packages']:
        q=Path(pp)
        ancestors.update(a.as_posix() for a in (q,*q.parents))
    lic_rows={}
    for ancestor in sorted(ancestors):
        tree=commit if ancestor=='.' else commit+':'+ancestor
        c,b,e=run_git(base,repo,trace,['ls-tree','-z',tree],archive_stdout=False)
        if c!=0:continue
        for r in parse_tree(b):
            if r['type']=='blob' and re.fullmatch(r'(?i)(license|notice|copying|copyright)([._-][a-z0-9._-]+)?',r['path']):
                rel=r['path'] if ancestor=='.' else ancestor+'/'+r['path'];lic_rows[rel]={**r,'path':rel}
    pinned.update(lic_rows)
    requested={r['oid'] for rel,r in pinned.items() if (rel in files or rel in lic_rows) and r['type']=='blob'}
    # Determine local object presence without lazy fetch; discard unrelated object index
    # instead of archiving object names.
    c,b,e=run_git(base,repo,trace,['cat-file','--batch-all-objects','--batch-check=%(objectname) %(objecttype)'],archive_stdout=False)
    available={row.split()[0] for row in b.decode('ascii','replace').splitlines() if row.endswith(' blob')} if c==0 else set()
    missing=sorted(requested-available)
    fetch_result=None
    if missing:raise ValueError('received bounded public blobs missing; offline verification refuses network')
    if False:
        # Network branch deliberately unreachable during second verification, not an alternate origin/auth retry. Exact blob
        # OIDs from the exact public tree. No arbitrary refs or checkout.
        q=run_git(base,repo,trace,['fetch','--no-tags','--no-write-fetch-head','--filter=blob:none','--stdin','origin'],local_only=False,inp=('\n'.join(missing)+'\n').encode())
        fetch_result={'requestedBlobOids':missing,'exit':q[0],'boundedObjectRead':True}
    facts=[]
    for rel,l in sorted(files.items()):
        r=pinned.get(rel)
        if not r or r['type']!='blob':
            facts.append({'path':rel,**l,'publicTreeEntry':r,'status':'missing-or-nonblob-path'});continue
        # Recompute local blob hash in actual format. Independently read bounded remote
        # blob offline, never trigger lazy network beyond explicit bounded request.
        localb,_=safe_bytes(rootplan['root'],rel)
        localoid=objhash(localb,'blob',fmt)
        c,b,e=run_git(base,repo,trace,['cat-file','blob',r['oid']],archive_stdout=False)
        public_sha=sha(b) if c==0 else None
        facts.append({'path':rel,**l,'publicTreeEntry':r,'localObjectFormat':fmt,'localBlobOid':localoid,'treeBlobOidMatchesLocal':localoid==r['oid'],'publicActualBlobRead':c==0,'publicReadSHA256':public_sha,'publicBlobOwnOidMatches':objhash(b,'blob',fmt)==r['oid'] if c==0 else None,'actualContentMatches':public_sha==l['localSHA256'] if c==0 else None,'modeMatches':(r['mode']=='100755')==l['localExecutable'],'status':'byte-match' if c==0 and public_sha==l['localSHA256'] and objhash(b,'blob',fmt)==r['oid'] else 'tree-object-match-content-unavailable' if c!=0 and localoid==r['oid'] else 'different-or-unverified'})
    extra_license_facts=[]
    for rel,row in sorted(lic_rows.items()):
        if rel in rootplan['licenses']:continue
        c,b,e=run_git(base,repo,trace,['cat-file','blob',row['oid']],archive_stdout=False)
        t=b.decode('utf8','replace').lower() if c==0 else ''
        extra_license_facts.append({'path':rel,'publicTreeEntry':row,'actualBlobRead':c==0,'sha256':sha(b) if c==0 else None,'canonicalOidMatches':objhash(b,'blob',fmt)==row['oid'] if c==0 else None,'hasMITTitle':'mit license' in t[:300] if c==0 else None,'notPresentInR9LocalLicenseChain':True})
    dump(out/(which+'-comparison-commands.json'),trace)
    return {'source':which,'publicUrl':pr['publicUrl'],'requestedCommit':pr['requestedCommit'],'actualCommit':commit,'publicCommitVerified':True,'actualCommitObjectHashVerified':True,'objectFormat':fmt,'publicTreeOid':pr['treeOid'],'status':'public-commit-tree-and-bounded-comparison','publicFileComparisonExecuted':True,'packages':package_sets,'licenseNoticePublicTreeMetadata':list(lic_rows.values()),'localLicensePaths':sorted(rootplan['licenses']),'additionalPublicLicenseNoticePaths':sorted(set(lic_rows)-set(rootplan['licenses'])),'additionalPublicLicenseNoticeFacts':extra_license_facts,'boundedBlobRead':fetch_result,'files':facts,'allPackageFileSetsMatch':all(x['exactFileSetMatches'] and not x['otherTreeEntries'] for x in package_sets),'allKnownBlobIdsMatch':all(x.get('treeBlobOidMatchesLocal') for x in facts),'allKnownActualPublicBytesMatch':all(x.get('actualContentMatches') is True and x.get('publicBlobOwnOidMatches') for x in facts),'noCheckout':True}
def main():
    a=argparse.ArgumentParser()
    for n in ('out','runtime','r9-result','frozen-input','fetch-summary'):a.add_argument('--'+n,type=Path,required=True)
    a=a.parse_args();out=a.out.resolve();runtime=a.runtime.resolve();assert str(out).startswith('/private/tmp/m17-') and str(runtime).startswith('/private/tmp/m17-')
    r9=json.loads(a.r9_result.read_text());source_plan=bounded_plan(r9)
    # Exact known public origins only; verify local PStack metadata identity without saving raw unrelated config.
    pmeta_raw=(source_plan['pstack']['root']/'CODEX_INSTALLATION.json').read_bytes();pmeta=json.loads(pmeta_raw)
    assert sha(pmeta_raw)==r9['sources']['pstack']['mirrorInstallMetadataSha'] and not (source_plan['pstack']['root']/'.git').exists()
    assert pmeta['repository']=='https://github.com/backnotprop/pstack' and pmeta['commit']=='25abb38559ddbabec563646224d09eff9a250eca' and pmeta['upstream_version']=='0.15.36'
    # Read only the known local origin field; never emit an arbitrary/private value.
    base=runtime/'matt';q=subprocess.run(['/usr/bin/git','-C',str(source_plan['matt']['root']),'config','--local','--get','remote.origin.url'],env=env(base),capture_output=True,timeout=10)
    expected='https://github.com/mattpocock/skills.git'
    assert q.returncode==0 and q.stdout.decode().strip()==expected,'Matt origin not exact permitted public URL (withheld)'
    inputs=[]
    for l in (a.frozen_input/'SHA256.txt').read_text().splitlines():
        h,n=l.split(None,1);x=a.frozen_input/n.strip();assert file_sha(x)==h;inputs.append({'path':x.name,'sha256':h})
    status={x['source']:x for x in json.loads(a.fetch_summary.read_text())}
    results=[]
    for group,plan in source_plan.items():
        files=local_snapshot(group,plan);pr=status[group]
        expect_commit=r9['sources'][group]['head'] if group=='matt' else pmeta['commit']
        assert pr['requestedCommit']==expect_commit
        result=public_compare(group,pr,plan,files,runtime/group,out)
        if group=='matt':result['localPinnedGit']=local_matt_git(plan,files,runtime/group,out,expect_commit)
        else:result['localInstalledMirrorOnly']=True
        # Local file contents unchanged throughout bounded read.
        assert local_snapshot(group,plan)==files
        result['localSourceUnchanged']=True
        results.append(result)
    dump(out/'result.json',{'scope':'R10 exact public Git source provenance; bounded R9 selected + named reference packages and ancestor license/NOTICE metadata. No checkout, third-party execution, install, model or account auth.','frozenInputs':inputs,'r9ResultSHA256':file_sha(a.r9_result),'fetchReceiptSHA256':file_sha(a.fetch_summary),'pstackMirrorMetadataSHA256':sha(pmeta_raw),'pstackDeclaredVersion':pmeta['upstream_version'],'results':results,'limitations':['Public transport success is evidence only for exact fetched Git commit and compared bounded files, not legal clearance or runtime authorization.','A missing or renamed path is not equivalence; no unrelated references, inferred upstream histories or alternative authenticated retries.','File content not archived; hashes and exact public tree metadata only.']})
    print(json.dumps([{'source':x['source'],'status':x['status'],'publicCommitVerified':x['publicCommitVerified'],'publicFileComparisonExecuted':x['publicFileComparisonExecuted'],'allKnownActualPublicBytesMatch':x.get('allKnownActualPublicBytesMatch')} for x in results],ensure_ascii=False))
if __name__=='__main__':main()
