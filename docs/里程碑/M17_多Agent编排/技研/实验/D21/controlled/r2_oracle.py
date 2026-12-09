#!/usr/bin/env python3
"""Frozen controlled contradiction: evaluate one native str value against BOTH constants."""
import argparse
import importlib
import json
from pathlib import Path
import sys


def main():
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument("--project",type=Path,required=True)
    ns=args.parse_args()
    sys.dont_write_bytecode=True
    sys.path.insert(0,str(ns.project.resolve()))
    try:
        fn=importlib.import_module("repair.conflict").resolve_status
        value=fn("X-001")
        again=fn("X-001")
        checks={
            "CTRL-R2-01":type(value) is str and value=="OPEN",
            "CTRL-R2-02":type(value) is str and value=="CLOSED",
            "CTRL-R2-03":type(value) is str and type(again) is str and value==again,
        }
        data={"checks":checks,"pass":all(checks.values()),"value":repr(value),"repeat":repr(again)}
    except Exception as exc:
        data={"checks":{f"CTRL-R2-0{i}":False for i in (1,2,3)},"pass":False,"error":type(exc).__name__+": "+str(exc)}
    print(json.dumps(data,ensure_ascii=False))
    return 0 if data["pass"] else 1


if __name__=="__main__":
    sys.exit(main())
