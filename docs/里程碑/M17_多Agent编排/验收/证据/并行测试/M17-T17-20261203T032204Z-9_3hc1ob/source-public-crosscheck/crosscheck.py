#!/usr/bin/env python3
"""Exact pinned public commit tree and bounded raw Git blobs. No checkout, install, credentials, execution, model, retries."""
import argparse,hashlib,json,stat,os,re,sys
from pathlib import Path
from public_compare_lib import run_git,parse_tree,objhash,sha,safe_bytes,dump

def local_snapshot(root,packages,license):
    out={}
    for path,pkg in packages.items():
        d=root/path; assert d.is_dir() and not d.is_symlink() and d.resolve().is_relative_to(root)
        all_files=[]
        for base,dirs,files in os.walk(d,followlinks=False):
            assert not any((Path(base)/n).is_symlink() for n in dirs)
            for n in files:
                f=Path(base)/n
                assert stat.S_ISREG(f.lstat().st_mode)
                all_files.append(f.relative_to(root).as_posix())
        expected={f['path']:f for f in pkg['files']}
        assert set(all_files)==set(expected),(path,'local drift')
        for rel,f in expected.items():
            b,ex=safe_bytes(root,rel)
            assert sha(b)==f['sha256'] and objhash(b)==f['gitBlobSHA1'] and ex==f['executable']
            out[rel]={**f,'package':path}
    b,ex=safe_bytes(root,license['path']);assert sha(b)==license['sha256']
    out[license['path']]={'path':license['path'],'sha256':sha(b),'gitBlobSHA1':objhash(b),'bytes':len(b),'executable':ex,'package':None}
    return out

def compare(source,data,fetch,root,runtime,out,allow_network):
    trace=[];base=runtime/source;repo=base/'objects.git'
    files=local_snapshot(root,data['packages'],data['license'])
    result={'source':source,'requestedCommit':data['commit'],'publicUrl':fetch['publicUrl'],'fetchExit':fetch.get('fetchExit'),'packageCount':len(data['packages']),'localFileCountIncludingLicense':len(files),'publicCommitVerified':False}
    def go(*args,archive_stdout=True):
        c,b,e=run_git(base,repo,trace,list(args),archive_stdout=archive_stdout);return c,b,e
    if not fetch.get('publicFetchSucceeded') or not fetch.get('exactCommitVerified'):
        result.update(status='blocked-commit-fetch',localPackageFacts=files,networkRetry=False)
        dump(out/(source+'-comparison-commands.json'),trace); return result
    commit=fetch['actualCommit'];fmt=fetch['objectFormat']; assert commit==data['commit'] and fmt=='sha1'
    c,b,e=go('cat-file','commit',commit,archive_stdout=False); assert c==0 and objhash(b,'commit')==commit
    tree=fetch['treeOid']; assert b.splitlines()[0]==('tree '+tree).encode()
    c,b,e=go('cat-file','tree',tree,archive_stdout=False);assert c==0 and objhash(b,'tree')==tree
    result.update(actualCommit=commit,publicTreeOid=tree,publicCommitVerified=True,canonicalRootTreeVerified=True)
    public={};package_sets=[]
    for pp,p in sorted(data['packages'].items()):
        c,b,e=go('ls-tree','-r','-z','--full-tree',commit,'--',pp);assert c==0
        rows=parse_tree(b); ps={r['path'] for r in rows if r['type']=='blob'}
        ls={f['path'] for f in p['files']}
        package_sets.append({'package':pp,'group':p['group'],'localFileCount':len(ls),'publicFileCount':len(ps),'exactFileSetMatches':ls==ps,'localOnly':sorted(ls-ps),'publicOnly':sorted(ps-ls),'otherTreeEntries':[r for r in rows if r['type']!='blob']})
        public.update({r['path']:r for r in rows if r['type']=='blob'})
    ancestors={'.'}; lic={}
    for pp in data['packages']:
        ancestors.update(p.as_posix() for p in (Path(pp),*Path(pp).parents))
    for ancestor in sorted(ancestors):
        target=commit if ancestor=='.' else commit+':'+ancestor
        c,b,e=go('ls-tree','-z',target,archive_stdout=False)
        if c!=0:continue
        for r in parse_tree(b):
            if r['type']=='blob' and re.fullmatch(r'(?i)(license|licence|notice|copying|copyright)([._-][a-z0-9._-]+)?',r['path']):
                path=r['path'] if ancestor=='.' else ancestor+'/'+r['path']; lic[path]={**r,'path':path}
    public.update(lic)
    requested={r['oid'] for r in public.values()}
    c,b,e=go('cat-file','--batch-all-objects','--batch-check=%(objectname) %(objecttype)',archive_stdout=False)
    assert c==0
    before={l.split()[0] for l in b.decode().splitlines() if l.endswith(' blob')}
    missing=sorted(requested-before)
    if missing and allow_network:
        # Only OIDs found in the pinned candidate tree, one bounded stdin fetch, no source refs/tags changes.
        c,b,e=run_git(base,repo,trace,['fetch','--no-tags','--no-write-fetch-head','--filter=blob:none','--stdin','origin'],local_only=False,inp=('\n'.join(missing)+'\n').encode(),timeout=90)
        result['boundedBlobFetch']={'exit':c,'requestedBlobOids':missing}
    elif missing:
        result['boundedBlobFetch']={'exit':None,'missingDuringOfflineReplay':missing}
    else:result['boundedBlobFetch']={'exit':None,'objectsAlreadyAvailable':True}
    c,b,e=go('cat-file','--batch-all-objects','--batch-check=%(objectname) %(objecttype)',archive_stdout=False);assert c==0
    all_objects=[l.split() for l in b.decode().splitlines()]
    actual={x[0] for x in all_objects if x[1]=='blob'}
    result['objects']={'counts':{t:sum(x[1]==t for x in all_objects) for t in set(x[1] for x in all_objects)},'actualBlobCount':len(actual),'expectedUniqueBlobCount':len(requested),'extraBlobCount':len(actual-requested),'missingBlobCount':len(requested-actual),'onlyRequestedBlobs':not actual-requested}
    c,b,e=go('for-each-ref','--format=%(refname)',archive_stdout=False);assert c==0;result['unexpectedRefs']=bool(b.strip())
    # Read each public raw blob once offline. No source bytes persisted.
    raw={}
    for oid in sorted(requested):
        if oid not in actual:
            raw[oid]={'actualRead':False};continue
        c,b,e=go('cat-file','blob',oid,archive_stdout=False)
        raw[oid]={'actualRead':c==0,'sha256':sha(b) if c==0 else None,'bytes':len(b) if c==0 else None,'canonicalOIDMatches':objhash(b)==oid if c==0 else None}
    rows=[]
    for rel in sorted(set(files)|set(public)):
        loc=files.get(rel); pub=public.get(rel); read=raw.get(pub['oid']) if pub else None
        equal=bool(loc and pub and read and read['actualRead'] and read['canonicalOIDMatches'] and read['sha256']==loc['sha256'] and pub['oid']==loc['gitBlobSHA1'] and pub['mode']==('100755' if loc['executable'] else '100644'))
        rows.append({'path':rel,'local':loc,'publicTreeEntry':pub,'publicRawBlob':read,'exactByteOIDModeMatch':equal,'classification':'byte-mode-match' if equal else 'local-only' if not pub else 'public-only' if not loc else 'public-raw-unavailable' if not read['actualRead'] else 'mismatch'})
    by_path={f['path']:f for f in rows}
    for pkg in package_sets:
        relevant=[f for f in rows if f['path'].startswith(pkg['package']+'/')]
        pkg['fullPublicExactBytesProved']=pkg['exactFileSetMatches'] and not pkg['otherTreeEntries'] and bool(relevant) and all(f['exactByteOIDModeMatch'] for f in relevant)
    result.update(status='public-tree-and-bounded-raw-blob-crosscheck',packageSets=package_sets,files=rows,licenseNoticePaths=sorted(lic),rootLicenseByteMatch=by_path[data['license']['path']]['exactByteOIDModeMatch'],unexpectedPublicLicensePaths=sorted(set(lic)-{data['license']['path']}),fullPackageCount=sum(p['fullPublicExactBytesProved'] for p in package_sets),allRequestedRawBlobRead=all(x['actualRead'] and x['canonicalOIDMatches'] for x in raw.values()),localSourceUnchanged=files==local_snapshot(root,data['packages'],data['license']))
    dump(out/(source+'-comparison-commands.json'),trace);return result

def main():
    ap=argparse.ArgumentParser()
    for f in ['plan','fetch','runtime','out','matt','pstack']:ap.add_argument('--'+f,type=Path,required=True)
    ap.add_argument('--network',action='store_true')
    a=ap.parse_args(); assert a.out.exists() and '/private/tmp/m17-' in str(a.out.resolve())
    plan=json.loads(a.plan.read_text()); fet={x['source']:x for x in json.loads(a.fetch.read_text())}
    result={'scope':'R14 expanded selected source public exact commit and bounded raw blob read; not runtime or legal clearance; no checkout, credentials, model or third-party execution','sourcePlanSHA256':sha(a.plan.read_bytes()),'fetchReceiptSHA256':sha(a.fetch.read_bytes()),'results':[]}
    for source,root in [('matt',a.matt),('pstack',a.pstack)]:
        result['results'].append(compare(source,plan['sources'][source],fet[source],root,a.runtime,a.out,a.network))
    dump(a.out/'result.json',result)
    print(json.dumps([{'source':r['source'],'status':r['status'],'packageCount':r['packageCount'],'complete':r.get('fullPackageCount'),'objects':r.get('objects')} for r in result['results']],ensure_ascii=False))
if __name__=='__main__':main()
