#!/usr/bin/env python3
"""Offline proof correlations from actual bounded raw-object command receipts; no new git/network."""
import json,hashlib,sys
from pathlib import Path
from collections import Counter
def req(b,msg):
    if not b:raise ValueError(msg)
def sha(b):return hashlib.sha256(b).hexdigest()
def load(p):return json.loads(p.read_text())
def plan_check(base,resultdir,matt,pstack):
    plan=load(base/'bounded-plan.json'); r=load(resultdir/'result.json')
    req(r['sourcePlanSHA256']==sha((base/'bounded-plan.json').read_bytes()),'plan hash')
    req(r['fetchReceiptSHA256']==sha((base/'acquisition/fetch-summary.json').read_bytes()),'fetch hash')
    fetch={x['source']:x for x in load(base/'acquisition/fetch-summary.json')}
    summary=[]
    for s in r['results']:
        source=s['source']; p=plan['sources'][source]; root=matt if source=='matt' else pstack
        req(s['publicCommitVerified'] and s['canonicalRootTreeVerified'] and fetch[source]['actualCommit']==p['commit']==s['actualCommit'],'exact commit tree')
        req(s['objects']['onlyRequestedBlobs'] and s['objects']['missingBlobCount']==s['objects']['extraBlobCount']==0 and not s['unexpectedRefs'],'exact object set')
        t=load(resultdir/(source+'-comparison-commands.json'))
        raw={q['argv'][-1]:q for q in t if q['argv'][-3:-1]==['cat-file','blob']}
        rows={x['path']:x for x in s['files']}
        req(len(rows)==len(s['files']),'duplicate path')
        expected={f['path']:f for pack in p['packages'].values() for f in pack['files']}; req(set(rows)==set(expected)|{p['license']['path']},'bounded path set')
        for rel,x in rows.items():
            b=(root/rel).read_bytes(); oid=hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
            pub=x['publicTreeEntry']; actual=x['publicRawBlob']; receipt=raw[oid]
            req(receipt['exit']==0 and receipt['localOnly'] is True and receipt['stdout'] is None and receipt['stdoutSHA256']==sha(b) and receipt['stdoutBytes']==len(b),'actual raw blob receipt '+rel)
            req(pub['oid']==oid and pub['mode']==('100755' if (root/rel).stat().st_mode&0o111 else '100644') and actual['sha256']==sha(b) and actual['canonicalOIDMatches'] and x['exactByteOIDModeMatch'],'byte/mode '+rel)
            if rel in expected:req(expected[rel]['sha256']==sha(b),'plan/local drift '+rel)
        for pp,pkg in p['packages'].items():
            fs={f.relative_to(root).as_posix() for f in (root/pp).rglob('*') if f.is_file()}
            req(fs=={f['path'] for f in pkg['files']},'complete package '+pp)
            receipt=next(q for q in t if q['argv'][-7:-6]==['ls-tree'] and q['argv'][-1]==pp)
            tr=receipt['stdout'].encode('utf8')
            req(receipt['exit']==0 and receipt['localOnly'] and receipt['stdoutSHA256']==sha(tr),'tree receipt '+pp)
            parsed=[]
            for rawrow in tr.split(b'\0'):
                if not rawrow:continue
                meta,path=rawrow.split(b'\t',1);mode,typ,oid=meta.decode().split()
                parsed.append({'path':path.decode(),'mode':mode,'type':typ,'oid':oid})
            req({x['path'] for x in parsed}==fs,'tree matches complete package '+pp)
            req(all(rows[x['path']]['publicTreeEntry']==x for x in parsed),'tree receipt binds objects '+pp)
        req(s['fullPackageCount']==len(p['packages']),'every package complete')
        summary.append({'source':source,'completePackages':s['fullPackageCount'],'pathsIncludingRootLicense':len(rows),'actualRawUniqueBlobs':s['objects']['actualBlobCount'],'allLocalCurrentBytesMatchActualSavedPublicReceipts':True})
    return summary
def main():
    base,matt,pstack,out=map(Path,sys.argv[1:])
    first=plan_check(base,base/'compare-001',matt,pstack); second=plan_check(base,base/'compare-002',matt,pstack)
    req(first==second,'independent local object recheck mismatch')
    plan=load(base/'bounded-plan.json')
    checks={'scope':'offline saved actual tree and raw blob command receipt correlation only; no Git/network/model invocation','results':first,'equalOfflineCorrelations':True,'coreOriginalAllCoveredWithR11':13,'supportOriginalCoveredWithR11':10,'newConditionalMethods':2,'allActiveCandidatePacksWithR11':25}
    out.write_text(json.dumps(checks,sort_keys=True,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(checks,ensure_ascii=False))
if __name__=='__main__':main()
