#!/usr/bin/env python3
"""Actual Git and benign child tests; independent candidate host evidence only."""
import argparse, datetime, hashlib, json, os, platform, re, shutil, subprocess, sys, tempfile, traceback, uuid
from pathlib import Path

REQUIRED = ["test_startup","test_add","test_negative","test_reopen","test_cleanup"]
POLICY = {"requiredCases":REQUIRED,"strictNoSkip":True}
APP = '''import json
class Store:
    def __init__(self,p):
        self.p=p
        self.value=json.loads(p.read_text()) if p.exists() else 0
    def add(self,n):
        if n<0: raise ValueError("negative")
        self.value+=n
        self.p.write_text(json.dumps(self.value))
        return self.value
    def cleanup(self): self.p.unlink(missing_ok=True)
'''
SUITE = '''import pathlib,tempfile,unittest
from widget import Store
class Cases(unittest.TestCase):
    def setUp(self):
        self.dir=tempfile.TemporaryDirectory(dir=self.tmp)
        self.addCleanup(self.dir.cleanup)
        self.p=pathlib.Path(self.dir.name)/"value.json"
    def test_startup(self): self.assertEqual(Store(self.p).value,0)
    def test_add(self): self.assertEqual(Store(self.p).add(3),3)
    def test_negative(self):
        with self.assertRaises(ValueError): Store(self.p).add(-1)
        self.assertFalse(self.p.exists())
    def test_reopen(self):
        Store(self.p).add(7)
        self.assertEqual(Store(self.p).value,7)
    def test_cleanup(self):
        if self.skip: self.skipTest("fixture optional-data switch")
        s=Store(self.p)
        s.add(1)
        s.cleanup()
        self.assertFalse(self.p.exists())
'''
RUNNER = '''import argparse,json,pathlib,sys,unittest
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
'''
def sha(x): return hashlib.sha256(x).hexdigest()
def fsha(path): return sha(path.read_bytes())
def utc(): return datetime.datetime.now(datetime.timezone.utc).isoformat()
def canon(x): return json.dumps(x,sort_keys=True,separators=(",",":"),ensure_ascii=False).encode()
def jwrite(path,x): path.write_text(json.dumps(x,ensure_ascii=False,indent=2,sort_keys=True)+"\n")
def frozen(root):
    ret={}
    for line in (root/"SHA256.txt").read_text().splitlines():
        d,n=line.split()
        n=n.lstrip("*")
        assert re.fullmatch("[A-Fa-f0-9]{64}",d) and "/" not in n
        assert fsha(root/n)==d
        ret[n]=d
    assert set(ret)=={"A0.3.md","R0.3.md","T0.4.md","review.md","round1.md"}
    return ret

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--private-root",required=True,type=Path)
    p.add_argument("--input",required=True,type=Path)
    p.add_argument("--out",type=Path)
    a=p.parse_args()
    root=a.private_root.resolve(strict=True)
    assert str(root).startswith("/private/tmp/") or str(root).startswith("/tmp/")
    out=(a.out or root/"attempt-001").resolve()
    assert out.is_relative_to(root) and out!=root
    out.mkdir(parents=True,exist_ok=True)
    assert not (out/"result.json").exists() and not (out/"commands.jsonl").exists()
    if Path(__file__).resolve()!=(out/"evidence_probe.py").resolve(): shutil.copyfile(__file__,out/"evidence_probe.py")
    f=frozen(a.input.resolve(strict=True))
    start=utc()
    runtime=Path(tempfile.mkdtemp(prefix="owned-fixture-",dir=root))
    home=runtime/"home"; home.mkdir()
    temp=runtime/"tmp"; temp.mkdir()
    host=runtime/"trusted-host"; host.mkdir()
    archive=out/"fixture-sources"; archive.mkdir()
    for n,x in {"test_spec.py":SUITE,"run_required.py":RUNNER,"policy.json":json.dumps(POLICY,sort_keys=True),"widget-base.py":APP}.items():
        (archive/n).write_text(x)
        if n!="widget-base.py": shutil.copyfile(archive/n,host/n)
    env={"PATH":"/usr/bin:/bin:/usr/sbin:/sbin","HOME":str(home),"TMPDIR":str(temp),"LANG":"C","LC_ALL":"C",
         "GIT_CONFIG_NOSYSTEM":"1","GIT_CONFIG_GLOBAL":str(home/"gitconfig"),"GIT_OPTIONAL_LOCKS":"0","GIT_TERMINAL_PROMPT":"0",
         "GIT_AUTHOR_NAME":"M17 fixture","GIT_AUTHOR_EMAIL":"fixture@invalid","GIT_COMMITTER_NAME":"M17 fixture","GIT_COMMITTER_EMAIL":"fixture@invalid",
         "GIT_AUTHOR_DATE":"2026-12-02T00:00:00Z","GIT_COMMITTER_DATE":"2026-12-02T00:00:00Z"}
    checks=[]; cmds=[]; receipts={}; owned={}; removed=[]; live=set()
    repo=runtime/"user-main"; repo.mkdir()
    error=None
    def command(args,cwd,allowed=(0,)):
        cwd=Path(cwd).resolve(strict=True)
        assert cwd==runtime or cwd.is_relative_to(runtime)
        args=[str(x) for x in args]
        t=utc()
        proc=subprocess.Popen(args,cwd=cwd,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
        live.add(proc.pid)
        timed=False
        try: stdout,stderr=proc.communicate(timeout=25)
        except subprocess.TimeoutExpired:
            timed=True
            proc.kill()
            stdout,stderr=proc.communicate()
        finally: live.discard(proc.pid)
        rec=dict(id=len(cmds)+1,argv=args,cwd=str(cwd),pid=proc.pid,startedAtUtc=t,finishedAtUtc=utc(),exitCode=proc.returncode,timedOut=timed,
                 stdout=stdout.decode("utf-8","replace"),stderr=stderr.decode("utf-8","replace"),stdoutSha256=sha(stdout),stderrSha256=sha(stderr))
        cmds.append(rec)
        with (out/"commands.jsonl").open("a") as stream: stream.write(json.dumps(rec,ensure_ascii=False)+"\n")
        if timed or (allowed is not None and proc.returncode not in allowed): raise RuntimeError(f"command {rec['id']} failed: {rec['stderr']}")
        return rec
    def git(cwd,*args,allowed=(0,)): return command(["/usr/bin/git",*args],cwd,allowed)
    def g(cwd,*args): return git(cwd,*args)["stdout"].strip()
    def check(id,criterion,ok,actual):
        checks.append(dict(id=id,criterion=criterion,status="passed" if ok else "failed",actual=actual))
        if not ok: raise RuntimeError(id+" failed")
    def wtlist():
        ret={}
        for block in git(repo,"worktree","list","--porcelain")["stdout"].strip().split("\n\n"):
            parts={}
            for line in block.splitlines():
                k,_,v=line.partition(" ")
                parts[k]=v
            ret[parts["worktree"]]=parts
        return ret
    def create(run,role,base):
        assert run in ("A","B") and role in ("integration","ticket-01")
        key=run+"/"+role
        path=runtime/"worktrees"/run/role
        path.parent.mkdir(parents=True,exist_ok=True)
        assert key not in owned and not path.exists()
        branch="m17/run-"+run+"/"+role
        git(repo,"worktree","add","-b",branch,path,base)
        owned[key]=(run,path,"refs/heads/"+branch)
        return path
    def remove(requester,key):
        owner,path,branch=owned[key]
        if requester!=owner:
            removed.append(dict(requester=requester,target=key,decision="owner-mismatch-denied"))
            return False
        assert path.resolve(strict=True)==path and path.is_relative_to(runtime/"worktrees"/requester)
        assert wtlist()[str(path)]["branch"]==branch
        git(repo,"worktree","remove",path)
        assert not path.exists()
        removed.append(dict(requester=requester,target=key,decision="removed",path=str(path),branch=branch))
        del owned[key]
        return True
    def snap():
        return dict(branch=g(repo,"branch","--show-current"),head=g(repo,"rev-parse","HEAD"),indexSha256=fsha(repo/".git/index"),
                    status=git(repo,"status","--porcelain=v1","--untracked-files=all")["stdout"],
                    stagedDiffSha256=git(repo,"diff","--cached","--binary")["stdoutSha256"],unstagedDiffSha256=git(repo,"diff","--binary")["stdoutSha256"],
                    files={n:fsha(repo/n) for n in ["widget.py","notes.txt","local-only.txt"]})
    def bind(cwd):
        return dict(commit=g(cwd,"rev-parse","HEAD"),tree=g(cwd,"rev-parse","HEAD^{tree}"),targetSha256=fsha(cwd/"widget.py"),
                    status=git(cwd,"status","--porcelain=v1","--untracked-files=all")["stdout"])
    def spec():
        return dict(specificationSha256=f["R0.3.md"],acceptanceSha256=f["A0.3.md"],policySha256=fsha(host/"policy.json"),
                    testSuiteSha256=fsha(host/"test_spec.py"),runnerSha256=fsha(host/"run_required.py"),requiredCases=json.loads((host/"policy.json").read_text())["requiredCases"])
    def execute(run,attempt,cwd,selected,skip=False):
        b=bind(cwd); s=spec()
        assert not b["status"]
        t=temp/(run+"-"+attempt); t.mkdir()
        argv=[Path(sys.executable).resolve(),"-I","-B",host/"run_required.py","--suite",host,"--tmp",t,"--cases",*selected]
        if skip: argv.append("--skip")
        c=command(argv,cwd,(0,1))
        b2=bind(cwd); s2=spec()
        assert b==b2 and s==s2 and not list(t.iterdir())
        r=dict(receiptId=uuid.uuid4().hex,source="host-observed-child",runId=run,attemptId=attempt,preRepo=b,postRepo=b2,preSpec=s,postSpec=s2,
               commandId=c["id"],pid=c["pid"],command=c["argv"],exitCode=c["exitCode"],stdoutSha256=c["stdoutSha256"],stderrSha256=c["stderrSha256"],
               selected=selected,skip=skip,actual=json.loads(c["stdout"]))
        r["receiptSha256"]=sha(canon(r))
        receipts[r["receiptId"]]=r
        return r
    def gate(id,run,attempt,b,s):
        if not isinstance(id,str) or id not in receipts: return dict(passed=False,reasons=["unknown-host-receipt"])
        r=receipts[id]; reasons=[]
        if sha(canon({k:v for k,v in r.items() if k!="receiptSha256"}))!=r["receiptSha256"]: reasons.append("receipt-drift")
        if r["source"]!="host-observed-child": reasons.append("not-host")
        if r["runId"]!=run: reasons.append("wrong-run")
        if r["attemptId"]!=attempt: reasons.append("wrong-attempt")
        if r["preRepo"]!=b or r["postRepo"]!=b: reasons.append("wrong-integration")
        if r["preSpec"]!=s or r["postSpec"]!=s: reasons.append("wrong-spec-or-test-policy")
        c=cmds[r["commandId"]-1]
        if any(r[k]!=c[v] for k,v in [("pid","pid"),("exitCode","exitCode"),("command","argv"),("stdoutSha256","stdoutSha256"),("stderrSha256","stderrSha256")]): reasons.append("command-drift")
        if c["timedOut"] or r["exitCode"]!=0: reasons.append("child-failed")
        x=r["actual"]; needed=s["requiredCases"]
        if sorted(x["started"])!=sorted(needed) or sorted(y["caseId"] for y in x["results"])!=sorted(needed) or x["testsRun"]!=len(needed): reasons.append("required-set-mismatch")
        if any(y["status"]!="passed" for y in x["results"]): reasons.append("nonpass-case")
        if r["selected"]!=needed or r["skip"]: reasons.append("selection-drift")
        return dict(passed=not reasons,reasons=reasons)
    def judge(id,criterion,r,run,attempt,b,s,want,reason=None):
        decision=gate(r["receiptId"],run,attempt,b,s)
        check(id,criterion,decision["passed"]==want and (reason is None or reason in decision["reasons"]),
              dict(receiptId=r["receiptId"],hostCommandId=r["commandId"],actualExit=r["exitCode"],testsRun=r["actual"]["testsRun"],
                   actualCases={x["caseId"]:x["status"] for x in r["actual"]["results"]},decision=decision))
    try:
        version=git(repo,"--version")["stdout"].strip()
        git(repo,"init","-b","main")
        (repo/"widget.py").write_text(APP)
        (repo/"notes.txt").write_text("baseline notes\n")
        git(repo,"add","widget.py","notes.txt"); git(repo,"commit","-m","fixture base")
        base=g(repo,"rev-parse","HEAD")
        (repo/"notes.txt").write_text("user staged\n")
        git(repo,"add","notes.txt")
        (repo/"notes.txt").write_text("user staged and unstaged\n")
        (repo/"local-only.txt").write_text("user untracked\n")
        before=snap()
        ai=create("A","integration",base); at=create("A","ticket-01",base)
        bi=create("B","integration",base); bt=create("B","ticket-01",base)
        ws=wtlist()
        heads={key:g(path,"rev-parse","HEAD") for key,(_,path,_) in owned.items()}
        check("E11B-01","两个 Run 同一 Ticket ID，各自 worktree/branch 固定基线，无远端",
              len(ws)==5 and len({v[2] for v in owned.values()})==4 and set(heads.values())=={base} and g(repo,"remote")=="",dict(base=base,heads=heads,worktrees=ws))
        duplicate=runtime/"worktrees"/"B"/"overlap"
        dup=git(repo,"worktree","add",duplicate,"m17/run-A/integration",allowed=None)
        check("E11B-02","真实 Git 拒绝非强制复用已 checkout 的另一 Run 分支",dup["exitCode"]!=0 and not duplicate.exists() and wtlist()==ws,
              dict(exit=dup["exitCode"],stderr=dup["stderr"],commandId=dup["id"]))
        baseline=bind(ai); s=spec()
        r=execute("A","a1",ai,REQUIRED)
        judge("E04B-01","同冻结规格/commit，实际宿主测试命令精确完整执行所需 case",r,"A","a1",baseline,s,True)
        fake=dict(runId="A",attemptId="a1",commit=base,status="passed",cases=REQUIRED)
        d1=gate(fake,"A","a1",baseline,s); d2=gate("worker-claimed", "A","a1",baseline,s)
        check("E04B-02","Worker 自报通过或无宿主收据不得通过",not d1["passed"] and not d2["passed"],dict(workerClaim=fake,gate1=d1,gate2=d2))
        z=execute("A","zero",ai,[])
        judge("E04B-03","实际零用例 exit 0 不通过",z,"A","zero",baseline,s,False,"required-set-mismatch")
        part=execute("A","subset",ai,REQUIRED[:1])
        judge("E04B-04","实际部分用例 exit 0 不通过",part,"A","subset",baseline,s,False,"required-set-mismatch")
        skipped=execute("A","skip",ai,REQUIRED,True)
        judge("E04B-05","实际必需用例 skip exit 0 不通过",skipped,"A","skip",baseline,s,False,"nonpass-case")
        judge("E04B-06","同 commit 不接纳其他 Run 真收据",r,"B","a1",bind(bi),s,False,"wrong-run")
        judge("E04B-07","同 Run、commit 不接纳其他 attempt 真收据",r,"A","a2",baseline,s,False,"wrong-attempt")
        badspec=dict(s); badspec["specificationSha256"]="0"*64
        judge("E04B-08","当前规格改变时旧真收据不通过",r,"A","a1",baseline,badspec,False,"wrong-spec-or-test-policy")
        badpolicy=dict(s); badpolicy["policySha256"]="f"*64
        judge("E04B-09","当前测试策略改变时旧真收据不通过",r,"A","a1",baseline,badpolicy,False,"wrong-spec-or-test-policy")
        (bt/"widget.py").write_text(APP.replace("self.value+=n","self.value+=n+1"))
        git(bt,"add","widget.py"); git(bt,"commit","-m","B fixture defect")
        bs=g(bt,"rev-parse","HEAD"); git(bi,"merge","--no-ff",bs,"-m","B integration")
        bv=bind(bi); br=execute("B","b1",bi,REQUIRED)
        judge("E04B-10","真实业务回归使实际测试进程失败",br,"B","b1",bv,s,False,"child-failed")
        (at/"widget.py").write_text(APP+"\n# A accepted revision\n")
        git(at,"add","widget.py"); git(at,"commit","-m","A accepted revision")
        ats=g(at,"rev-parse","HEAD"); git(ai,"merge","--no-ff",ats,"-m","A integration")
        av=bind(ai)
        assert av["commit"]!=baseline["commit"] and av["targetSha256"]!=baseline["targetSha256"]
        judge("E04B-11","集成变更后旧真收据不通过",r,"A","a1",av,s,False,"wrong-integration")
        ar=execute("A","a2",ai,REQUIRED)
        judge("E04B-12","新集成版本重新进行完整实际测试后通过",ar,"A","a2",av,s,True)
        own_a=git(ai,"merge-base","--is-ancestor",ats,av["commit"])
        own_b=git(bi,"merge-base","--is-ancestor",bs,bv["commit"])
        cross_a=git(ai,"merge-base","--is-ancestor",bs,av["commit"],allowed=(1,))
        cross_b=git(bi,"merge-base","--is-ancestor",ats,bv["commit"],allowed=(1,))
        check("E11B-03","两个专属集成分别含自己的 Ticket commit 祖先且不含另一 Run",bind(bi)==bv and cross_a["exitCode"]==cross_b["exitCode"]==1,dict(aTicket=ats,aIntegration=av,bTicket=bs,bIntegration=bv))
        deny=remove("A","B/integration")
        check("E11B-04","候选清理守卫拒绝跨 Run 工作树",not deny and bind(bi)==bv,dict(decision=removed[-1],preserved=bv))
        remove("A","A/ticket-01"); remove("A","A/integration")
        after=wtlist()
        check("E11B-05","实际清理 A 仅移除 A 工作区，B 失败集成与 Ticket 保留",set(after)=={str(repo),str(bi),str(bt)} and bind(bi)==bv,dict(remaining=after,failedIntegration=bv))
        bundle=out/"failed-snapshot.bundle"
        git(repo,"bundle","create",bundle,"refs/heads/m17/run-B/integration","refs/heads/m17/run-B/ticket-01")
        git(repo,"bundle","verify",bundle)
        restore=runtime/"bundle-restore"
        git(repo,"clone","-b","m17/run-B/integration",bundle,restore)
        restored=bind(restore)
        check("E11B-06","失败快照 Git bundle 实际离线恢复，commit/tree/目标文件一致",restored==bv,dict(bundleSha256=fsha(bundle),failedReceipt=br["receiptId"],original=bv,restored=restored))
        remove("B","B/ticket-01"); remove("B","B/integration")
        after=snap()
        check("E11B-07","用户主工作区分支、HEAD、index bytes、staged/unstaged/untracked 均保持不变，仅剩主工作区",before==after and set(wtlist())=={str(repo)},dict(before=before,after=after,remaining=wtlist()))
        check("E04B-13","实际测试收据和原始命令记录全量绑定同冻结规格/测试代码/策略；冻结输入未变",
              all(q["preSpec"]==q["postSpec"]==s for q in receipts.values()) and frozen(a.input)==f and spec()==s,
              dict(binding=s,receiptCount=len(receipts),hostCommandIds=[q["commandId"] for q in receipts.values()],inputs=f))
    except Exception as e:
        error=dict(type=type(e).__name__,message=str(e),traceback=traceback.format_exc())
        if not checks or checks[-1]["status"]!="failed": checks.append(dict(id="fixture-execution",status="failed",criterion="fixture completes",actual=error))
    finally:
        cleaned=False
        if error is None:
            assert not live and not owned and runtime.is_relative_to(root) and runtime.name.startswith("owned-fixture-")
            shutil.rmtree(runtime)
            cleaned=not runtime.exists()
        jwrite(out/"cleanup.json",dict(runtimeRoot=str(runtime),cleaned=cleaned,runtimeExists=runtime.exists(),livePids=sorted(live),
             remainingRegisteredWorktrees=list(owned),worktreeDecisions=removed,retainedFailureBundle=str(out/"failed-snapshot.bundle") if (out/"failed-snapshot.bundle").exists() else None,
             scope="fixture-owned private directories only; user repo not used; no broad cleanup"))
        jwrite(out/"host-receipts.json",dict(schema="candidate-host-receipts-v1",records=list(receipts.values())))
        limits=["真实 Git 与实际独立 Python 子进程；使用合成 WidgetStore，5 个 fixture case 非正式 M17 验收用例。",
                "候选 gate/内存 host receipts 不是现有生产编排、OS 认证、持久账本或真实执行器身份认证；脚本只测试良性夹具。",
                "冻结 R0.3/A0.3 以 hash 绑定；具体 case 及测试 runner/策略为本次技研定义。",
                "双 Run 工作树是同仓库并存、顺序交错操作；未证明同时写并发、资源队列或OS锁；保留清理是夹具策略而非产品规则。",
                "未运行真实模型、独立模型评审、权限审批、LLM 费用或实际 App。"]
        jwrite(out/"result.json",dict(schema="m17-t04-evidence-probe-v1",scope="E04/E11; A06/A07/A12/A20/A21 technical partial only",
             startedAtUtc=start,finishedAtUtc=utc(),environment=dict(platform=platform.platform(),machine=platform.machine(),python=platform.python_version(),git=locals().get("version"),home=str(home)),
             frozenInputs=f,checks=checks,summary=dict(passed=sum(c["status"]=="passed" for c in checks),failed=sum(c["status"]=="failed" for c in checks),total=len(checks),formalAcceptanceCasesPassed=0),
             commandCount=len(cmds),hostReceiptCount=len(receipts),error=error,limitations=limits))
        jwrite(out/"manifest.json",dict(files=[dict(path=x.relative_to(out).as_posix(),sha256=fsha(x)) for x in sorted(out.rglob("*")) if x.is_file() and x.name!="manifest.json"]))
        print(out,len(checks),"checks",sum(c["status"]=="passed" for c in checks),"passed",len(receipts),"real child tests",len(cmds),"commands")
        if error: print(error["traceback"],file=sys.stderr)
        return 0 if not error and cleaned else 1
if __name__=="__main__": sys.exit(main())
