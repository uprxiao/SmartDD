#!/usr/bin/env python3
import hashlib,json,sys
from pathlib import Path
def normalized(x):
    def visit(v,key=None):
        if isinstance(v,dict):return {k:visit(val,k) for k,val in v.items()}
        if isinstance(v,list):
            if key=="actualOSProcesses":
                assert len(v)==2 and all(type(x) is int for x in v) and v[0]!=v[1]
                return ["first-real-pid","second-real-pid"]
            return [visit(a,key) for a in v]
        if key=="pid":
            assert type(v) is int and v>0
            return "real-fault-child-pid"
        return v
    return visit(x)
def main():
    a,b=(json.loads(Path(x).read_text()) for x in sys.argv[1:3]);x=normalized(a);y=normalized(b);assert x==y
    print(json.dumps({"status":"matched twice","casesPerRun":len(a["checks"]),"onlyRealPIDFieldsNormalized":True,"normalizedSHA256":hashlib.sha256(json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()).hexdigest(),"formalPassed":0},indent=2))
if __name__=="__main__":main()
