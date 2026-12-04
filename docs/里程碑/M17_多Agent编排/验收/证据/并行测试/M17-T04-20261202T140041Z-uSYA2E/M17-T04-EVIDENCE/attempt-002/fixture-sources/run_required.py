import argparse,json,pathlib,sys,unittest
p=argparse.ArgumentParser()
p.add_argument("--suite",required=True)
p.add_argument("--tmp",required=True)
p.add_argument("--cases",nargs="*",required=True)
p.add_argument("--skip",action="store_true")
a=p.parse_args()
sys.path.insert(0,str(pathlib.Path.cwd()))
sys.path.insert(0,a.suite)
from test_spec import Cases
class Result(unittest.TestResult):
    def __init__(self):
        super().__init__()
        self.records=[]
        self.started=[]
    def startTest(self,t):
        super().startTest(t)
        self.started.append(t._testMethodName)
    def rec(self,t,s,d=None): self.records.append(dict(caseId=t._testMethodName,status=s,detail=d))
    def addSuccess(self,t):
        super().addSuccess(t)
        self.rec(t,"passed")
    def addFailure(self,t,e):
        super().addFailure(t,e)
        self.rec(t,"failed",self._exc_info_to_string(e,t))
    def addError(self,t,e):
        super().addError(t,e)
        self.rec(t,"error",self._exc_info_to_string(e,t))
    def addSkip(self,t,e):
        super().addSkip(t,e)
        self.rec(t,"skipped",e)
Cases.tmp=a.tmp
Cases.skip=a.skip
res=Result()
unittest.TestSuite(Cases(c) for c in a.cases).run(res)
print(json.dumps(dict(testsRun=res.testsRun,started=res.started,results=res.records,successful=res.wasSuccessful()),sort_keys=True))
sys.exit(0 if res.wasSuccessful() else 1)
