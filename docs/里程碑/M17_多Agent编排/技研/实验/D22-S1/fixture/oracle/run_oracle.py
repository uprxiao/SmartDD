#!/usr/bin/env python3
"""Run frozen independent D22-S1 oracle against a separately provided project path."""
import argparse
import importlib.util
import json
from pathlib import Path
import sys
import time
import unittest

sys.dont_write_bytecode = True


def load_module():
    path=Path(__file__).with_name("test_acceptance.py")
    spec=importlib.util.spec_from_file_location("d22_s1_independent_oracle",path)
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class Result(unittest.TestResult):
    def __init__(self):
        super().__init__()
        self.rows=[]
        self.start_times={}
        self.subfail={}
    def startTest(self,test):
        super().startTest(test)
        self.start_times[test.id()]=time.monotonic()
    def row(self,test,status,detail=None):
        ac=test._testMethodName.split("_")[1]
        self.rows.append({"ac":ac,"method":test._testMethodName,"status":status,
                          "seconds":round(time.monotonic()-self.start_times[test.id()],6),
                          **({"detail":detail} if detail is not None else {})})
    def addSuccess(self,test):
        super().addSuccess(test)
        self.row(test,"PASS")
    def addFailure(self,test,err):
        super().addFailure(test,err)
        self.row(test,"FAIL",self._exc_info_to_string(err,test))
    def addError(self,test,err):
        super().addError(test,err)
        self.row(test,"ERROR",self._exc_info_to_string(err,test))
    def addSkip(self,test,reason):
        super().addSkip(test,reason)
        self.row(test,"SKIP",reason)
    def addSubTest(self,test,subtest,err):
        super().addSubTest(test,subtest,err)
        if err is not None:
            self.subfail.setdefault(test.id(),[]).append({"status":"FAIL" if issubclass(err[0],test.failureException) else "ERROR","detail":self._exc_info_to_string(err,subtest)})
    def stopTest(self,test):
        if test.id() in self.subfail and not any(
            r["method"]==test._testMethodName for r in self.rows
        ):
            details=self.subfail[test.id()]
            self.row(test,"ERROR" if any(d["status"]=="ERROR" for d in details) else "FAIL",details)
        super().stopTest(test)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project",type=Path,help="separate candidate project root")
    parser.add_argument("--ac",nargs="+",help="optional exact AC IDs to run")
    parser.add_argument("--list",action="store_true",help="discover AC IDs without loading candidate code")
    parser.add_argument("--json-out",type=Path,help="also write result JSON to a supplied path")
    args=parser.parse_args()
    cls=load_module().Acceptance
    names=unittest.defaultTestLoader.getTestCaseNames(cls)
    ids={name.split("_")[1]:name for name in names}
    assert len(ids)==len(names)==6 and sorted(ids)==["AC%02d"%i for i in range(1,7)]
    if args.list:
        print(json.dumps({"count":len(ids),"acceptance":sorted(ids)},indent=2))
        return 0
    if not args.project or not args.project.is_dir():
        parser.error("--project must name a candidate project directory")
    if args.project.resolve()==Path(__file__).parent.resolve():
        parser.error("candidate project must be distinct from oracle directory")
    project=args.project.resolve()
    sys.path.insert(0,str(project))
    selected=sorted(ids) if args.ac is None else args.ac
    if len(set(selected))!=len(selected) or any(ac not in ids for ac in selected):
        parser.error("--ac must contain distinct known AC IDs")
    result=Result()
    start=time.monotonic()
    unittest.TestSuite(cls(ids[ac]) for ac in selected).run(result)
    report={"project":str(project),"selected":selected,"cases":len(selected),
            "passed":sum(r["status"]=="PASS" for r in result.rows),
            "not_passed":sum(r["status"]!="PASS" for r in result.rows),
            "seconds":round(time.monotonic()-start,6),"results":result.rows}
    content=json.dumps(report,ensure_ascii=False,indent=2)+"\n"
    print(content,end="")
    if args.json_out:
        args.json_out.write_text(content,encoding="utf-8")
    return 0 if report["passed"]==len(selected) and result.wasSuccessful() else 1


if __name__=="__main__":
    sys.exit(main())
