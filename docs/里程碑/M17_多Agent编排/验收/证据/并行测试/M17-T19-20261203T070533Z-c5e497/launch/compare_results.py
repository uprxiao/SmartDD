#!/usr/bin/env python3
"""Compare complete independent candidate evidence except fresh IDs and real PIDs."""
import hashlib,json,re,sys
from pathlib import Path
def normalized(x):
    ids={}
    def visit(v,key=None):
        if isinstance(v,dict):return {k:visit(val,k) for k,val in v.items()}
        if isinstance(v,list):
            if key=="actualOSProcesses":
                assert len(v)==2 and all(type(x) is int for x in v) and v[0]!=v[1]
                return ["first-real-pid","second-real-pid"]
            return [visit(a,key) for a in v]
        if key in ("prepareId","receiptId","runId") and v is not None:
            assert re.fullmatch("[a-f0-9]{32}",v),(key,v)
            if v not in ids:ids[v]="id-%03d"%(len(ids)+1)
            return ids[v]
        return v
    return visit(x),len(ids)
def main():
    a,b=(json.loads(Path(f).read_text()) for f in sys.argv[1:3])
    na,ni=normalized(a);nb,nj=normalized(b)
    assert ni==nj and na==nb
    result={"status":"matched twice","casesPerRun":len(a["checks"]),"normalizedCompleteEvidenceEqual":True,"freshIdsPerRun":ni,"permittedDifferences":["fresh prepareId/receiptId/runId preserving equality relationships","real distinct OS PIDs per race"],"normalizedSHA256":hashlib.sha256(json.dumps(na,sort_keys=True,ensure_ascii=False,separators=(",",":")).encode()).hexdigest(),"formalPassed":0}
    print(json.dumps(result,ensure_ascii=False,indent=2))
if __name__=="__main__":main()
