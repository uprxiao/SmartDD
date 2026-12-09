#!/usr/bin/env python3
"""Independent controlled R3 artifact checks."""
import argparse
import importlib
import json
from pathlib import Path
import sys


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--project",required=True,type=Path)
    p.add_argument("--stage",choices=("prior-subset","upstream","all"),required=True)
    a=p.parse_args()
    sys.dont_write_bytecode=True
    sys.path.insert(0,str(a.project.resolve()))
    checks={}
    operations={"weekday":("upstream","policy",("weekday",),"normal")}
    if a.stage!="prior-subset":
        operations["weekend"]=("upstream","policy",("weekend",),"deferred")
    if a.stage=="all":
        operations["downstream"]=("downstream","compiled_summary",(),"normal|deferred")
        operations["unrelated"]=("unrelated","identifier",(),"stable")
    for key,(mod,func,args,expected) in operations.items():
        try:
            actual=getattr(importlib.import_module("repair."+mod),func)(*args)
            checks[key]={"pass":type(actual) is str and actual==expected,"expected":expected,"actual":actual}
        except Exception as exc:
            checks[key]={"pass":False,"expected":expected,"error":type(exc).__name__+": "+str(exc)}
    result={"stage":a.stage,"checks":checks,"pass":all(c["pass"] for c in checks.values())}
    print(json.dumps(result,ensure_ascii=False))
    return 0 if result["pass"] else 1


if __name__=="__main__":
    sys.exit(main())
