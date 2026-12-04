#!/usr/bin/env python3
"""Read-only archived native evidence ingestion + isolated SQLite candidate. No providers."""
import copy,hashlib,json,sqlite3,sys,tempfile
from pathlib import Path

BOT=Path("docs/里程碑/M18_Bots数字员工/验收/证据/并行测试/M18-T02-20261203T070533Z-3b134a/bot-native")
FLOW=Path("docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-T19-20261203T070533Z-c5e497/flow-native")
FIELDS=("totalTokens","inputTokens","outputTokens","cachedInputTokens","cacheWriteInputTokens","reasoningOutputTokens")
def canon(x):return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(",",":"))
def sha(b):return hashlib.sha256(b).hexdigest()
def dig(x):return sha(canon(x).encode())
def eq(a,b):assert a==b,(a,b)
def read(p):return json.loads(p.read_text())

def extract(repo):
    files={}; manifests={}
    def group(rel):
        p=repo/rel/"group-manifest.json";j=read(p);manifests[str(rel/"group-manifest.json")]=sha(p.read_bytes())
        return {x["path"]:x for x in j["files"]}
    bm=group(BOT);fm=group(FLOW)
    def checked(rel,p,m):
        path=repo/rel/p; b=path.read_bytes();eq(len(b),m[str(p)]["bytes"]);eq(sha(b),m[str(p)]["sha256"])
        files[str(rel/p)]=sha(b);return json.loads(b)
    rows=[]
    def from_frames(rel,frames_file,manifest,wrapped,host_facts=None,flow_summary=None):
        data=checked(rel,frames_file,manifest)
        proc={}
        for i,x in enumerate(data):
            x=x["message"] if wrapped else x
            method=x.get("method",""); q=x.get("params",{})
            if method=="thread/tokenUsage/updated":
                key=(q["threadId"],q["turnId"]); t=q["tokenUsage"];last={k:t["last"][k] for k in FIELDS}
                assert all(type(v) is int and v>=0 for v in last.values())
                p=proc.setdefault(key,{"usage":[],"terminal":[]})
                p["usage"].append({"index":i,"frameSHA256":dig(x),"last":last,"threadTotalTokens":t["total"]["totalTokens"]})
            elif method=="turn/completed":
                turn=q["turn"]; key=(q["threadId"],turn["id"]);p=proc.setdefault(key,{"usage":[],"terminal":[]})
                p["terminal"].append({"index":i,"frameSHA256":dig(x),"status":turn["status"]})
        previous_total={}
        ordered=sorted(proc.items(),key=lambda kv:min(v["index"] for v in kv[1]["usage"]+kv[1]["terminal"]))
        for (thread,turn),events in ordered:
            assert events["usage"] and len(events["terminal"])==1
            terminal=events["terminal"][0];eq(terminal["status"],"completed")
            sample=events["usage"][-1];assert sample["index"]<terminal["index"]
            source={"path":str(rel/frames_file),"fileSHA256":files[str(rel/frames_file)]}
            if host_facts:
                host_file,host=host_facts
                match=[r for r in host["turns"] if r["native_turn_id"]==turn]
                eq(len(match),1);r=match[0];eq(r["status"],"completed");assert r["run_id"]
                run="bot-m14:"+r["run_id"]
                binding={"kind":"actual M14 host DB fact (not M17 WorkflowRun)","taskId":r["task_id"],"hostTurnId":r["turn_id"],"hostRunId":r["run_id"],"sourceKind":r["source_kind"],"file":str(rel/host_file),"fileSHA256":files[str(rel/host_file)]}
            else:
                f,ss=flow_summary
                eq(ss["thread"]["id"],thread);eq(ss["turnId"],turn);eq(ss["status"],"completed");eq(ss["terminalStatus"],"completed")
                label=ss["label"]
                label_expected=frames_file.name.removesuffix("-rpc-redacted.json");eq(label,label_expected)
                run="flow-candidate:"+("-".join(label.split("-")[:3]))
                binding={"kind":"actual flow candidate native summary (not M17 WorkflowRun)","nodeLabel":label,"file":str(rel/f),"fileSHA256":files[str(rel/f)]}
            base={"provider":"codex","threadId":thread,"turnId":turn,"operationKey":"codex:"+thread+":"+turn,"runCandidate":run}
            terminal_event={**base,"event":"terminal","nativeStatus":"completed","source":source,"frameIndex":terminal["index"],"frameSHA256":terminal["frameSHA256"]}
            usage_event={**base,"event":"usage","unit":"native-final-last-sample-tokens","last":sample["last"],"source":source,"frameIndex":sample["index"],"frameSHA256":sample["frameSHA256"]}
            prior=previous_total.get(thread,0); delta=sample["threadTotalTokens"]-prior
            summed=sum(s["last"]["totalTokens"] for s in events["usage"]);eq(delta,summed)
            previous_total[thread]=sample["threadTotalTokens"]
            rows.append({**base,"binding":binding,"terminalEvent":terminal_event,"usageEvent":usage_event,
                         "diagnostic":{"nativeUsageSamples":events["usage"],"lastSamplesTotalTokensSum":summed,"threadTotalDelta":delta,"priorObservedThreadTotal":prior,"onlyFinalLastSampleAttributed":True}})
    for live in ("live-001","live-002"):
        hfile=Path(live)/"host-db-facts.json";host=checked(BOT,hfile,bm)
        fs=sorted(Path(p) for p in bm if p.startswith(live+"/") and p.endswith("-native-frames.json"))
        before=len(rows)
        for f in fs:from_frames(BOT,f,bm,False,host_facts=(hfile,host))
        eq(len(rows)-before,len([r for r in host["turns"] if r["status"]=="completed" and r["native_turn_id"]]))
    for f in sorted(Path(p) for p in fm if p.startswith("evidence/run-") and p.endswith("-rpc-redacted.json")):
        ss_file=f.with_name(f.name.replace("-rpc-redacted.json","-summary.json"));ss=checked(FLOW,ss_file,fm)
        from_frames(FLOW,f,fm,True,flow_summary=(ss_file,ss))
    eq(len(rows),14);eq(len({r["operationKey"] for r in rows}),14)
    assert any(r["diagnostic"]["threadTotalDelta"]>r["usageEvent"]["last"]["totalTokens"] for r in rows)
    return {"manifestsReadOnly":manifests,"checkedSourceFileSHA256":files,"rows":rows,"candidateTurnCount":len(rows),
            "observedFinalLastTokensTotal":sum(r["usageEvent"]["last"]["totalTokens"] for r in rows),
            "diagnosticAllObservedLastSamplesTotal":sum(r["diagnostic"]["lastSamplesTotalTokensSum"] for r in rows),
            "scope":"archived actual Codex thread/turn, host bound or native candidate label, candidate operation keys; no claim of complete-turn or vendor billing"}

SCHEMA="""
PRAGMA foreign_keys=ON;
CREATE TABLE operation(operation_key TEXT PRIMARY KEY,run_candidate TEXT NOT NULL,provider TEXT NOT NULL,thread TEXT NOT NULL,turn TEXT NOT NULL,
 terminal_expected TEXT NOT NULL,usage_expected TEXT NOT NULL,terminal_seen TEXT,usage_seen TEXT,state TEXT NOT NULL CHECK(state IN ('unknown','terminal')),
 UNIQUE(provider,thread,turn));
CREATE TABLE issuance(operation_key TEXT PRIMARY KEY REFERENCES operation(operation_key),source_kind TEXT NOT NULL);
CREATE TABLE attribution(operation_key TEXT PRIMARY KEY REFERENCES operation(operation_key),run_candidate TEXT NOT NULL,last_json TEXT NOT NULL,unit TEXT NOT NULL,
 receipt_digest TEXT NOT NULL,actual_billed_amount TEXT NULL CHECK(actual_billed_amount IS NULL),full_turn_completeness TEXT NOT NULL);
CREATE TABLE conflict(operation_key TEXT REFERENCES operation(operation_key),event_digest TEXT NOT NULL,payload TEXT NOT NULL,reason TEXT NOT NULL,PRIMARY KEY(operation_key,event_digest));
CREATE TRIGGER immutable_attribution BEFORE UPDATE ON attribution BEGIN SELECT RAISE(ABORT,'attribution immutable');END;
CREATE TRIGGER immutable_terminal BEFORE UPDATE ON operation WHEN OLD.state='terminal' BEGIN SELECT RAISE(ABORT,'terminal immutable');END;
"""
class Fault(Exception):pass
class Ledger:
    def __init__(self,p):self.path=p
    def connect(self):
        c=sqlite3.connect(self.path,isolation_level=None);c.row_factory=sqlite3.Row;c.execute("PRAGMA foreign_keys=ON");return c
    def init(self):
        c=self.connect();c.executescript(SCHEMA);c.execute("PRAGMA journal_mode=WAL");c.close()
    def tx(self,fn,fail=False):
        c=self.connect()
        try:
            c.execute("BEGIN IMMEDIATE");r=fn(c)
            if fail:raise Fault("fixture failure before commit")
            c.commit();return r
        except BaseException:
            if c.in_transaction:c.rollback()
            raise
        finally:c.close()
    def issue(self,r):
        # fixture registers an operation issued to the native binding before observing its receipt.
        def op(c):
            key=r["operationKey"];old=c.execute("SELECT * FROM operation WHERE operation_key=?",(key,)).fetchone()
            values=(r["runCandidate"],r["provider"],r["threadId"],r["turnId"],canon(r["terminalEvent"]),canon(r["usageEvent"]))
            if old:
                eq(tuple(old[k] for k in ("run_candidate","provider","thread","turn","terminal_expected","usage_expected")),values);return "duplicate"
            c.execute("INSERT INTO operation VALUES(?,?,?,?,?,?,?,NULL,NULL,'unknown')",(key,*values))
            c.execute("INSERT INTO issuance VALUES(?,?)",(key,"fixture map to real archived native turn"));return "registered"
        return self.tx(op)
    def ingest(self,key,event,fail=False):
        def op(c):
            o=c.execute("SELECT * FROM operation WHERE operation_key=?",(key,)).fetchone()
            if not o:return "unbound"
            if event.get("event") not in ("terminal","usage") or canon(event)!=o[event["event"]+"_expected"]:
                c.execute("INSERT OR IGNORE INTO conflict VALUES(?,?,?,?)",(key,dig(event),canon(event),"binding/evidence differs"));return "conflict"
            col=event["event"]+"_seen"
            if o[col] is not None:return "duplicate"
            c.execute(f"UPDATE operation SET {col}=? WHERE operation_key=?",(dig(event),key))
            o=c.execute("SELECT * FROM operation WHERE operation_key=?",(key,)).fetchone()
            if o["terminal_seen"] and o["usage_seen"]:
                usage=json.loads(o["usage_expected"])
                c.execute("INSERT INTO attribution VALUES(?,?,?,?,?,NULL,?)",(key,o["run_candidate"],canon(usage["last"]),usage["unit"],dig({"terminal":o["terminal_seen"],"usage":o["usage_seen"]}),"unknown-beyond-reported-last-sample"))
                c.execute("UPDATE operation SET state='terminal' WHERE operation_key=?",(key,))
                return "attributed"
            return "waiting"
        return self.tx(op,fail=fail)
    def report(self,run=None):
        def op(c):
            filt=" WHERE run_candidate=?" if run else "";args=(run,) if run else ()
            ops=[dict(x) for x in c.execute("SELECT operation_key,state,terminal_seen,usage_seen FROM operation"+filt+" ORDER BY operation_key",args)]
            attr=[dict(x) for x in c.execute("SELECT * FROM attribution"+filt+" ORDER BY operation_key",args)]
            unknown=[x["operation_key"] for x in ops if x["state"]=="unknown"]
            totals=None if not attr else {k:sum(json.loads(x["last_json"])[k] for x in attr) for k in FIELDS}
            return {"runCandidate":run,"issuedOnceCount":len(ops),"attributedCount":len(attr),"unknownOperationCount":len(unknown),"unknownOperationKeys":unknown,
                    "knownReportedLastSampleTokenFields":totals,"metric":"native-final-last-sample-tokens","fullTurnCompletenessAndBillingVerified":False,"actualBilledMoney":None}
        return self.tx(op)
    def gate(self,run,max_dispatch=None,max_known_last=None,require_complete_or_hard=False):
        r=self.report(run);n=r["issuedOnceCount"];u=r["unknownOperationCount"];tokens=r["knownReportedLastSampleTokenFields"];v=tokens["totalTokens"] if tokens else None
        if max_dispatch is not None and n>=max_dispatch:return "block-known-dispatch-count"
        if max_known_last is not None:
            if v is not None and v>=max_known_last:return "block-known-reported-last-sample-limit"
            if u:return "block-unresolved-usage"
        if require_complete_or_hard:return "block-unverifiable-completeness-or-hard-cap"
        return "allow-next-distinct-dispatch-under-explicit-candidate-policy"
    def integrity(self):
        return self.tx(lambda c:{"sqliteIntegrity":c.execute("PRAGMA integrity_check").fetchone()[0],"foreignKeys":len(c.execute("PRAGMA foreign_key_check").fetchall()),"conflictRows":c.execute("SELECT COUNT(*) FROM conflict").fetchone()[0]})

def run(repo,out):
    evidence=extract(repo);rows=evidence["rows"];root=Path(__file__).resolve().parent;out=Path(out).resolve();assert out.parent==root and str(root).startswith("/private/tmp/")
    checks=[]
    def check(id_,desc,data):checks.append({"id":id_,"desc":desc,"status":"passed","evidence":data});print(id_,"PASS",desc,flush=True)
    check("U01","14 actual completed native thread/turn bindings, final last matched against verified original frames",{"count":len(rows),"verifiedReadOnlyFiles":len(evidence["checkedSourceFileSHA256"]),"lastSampleTotal":evidence["observedFinalLastTokensTotal"],"diagnosticSum":evidence["diagnosticAllObservedLastSamplesTotal"]})
    with tempfile.TemporaryDirectory(prefix="runtime-",dir=root) as tmp:
        p=Path(tmp)/"candidate.sqlite";l=Ledger(p);l.init()
        for r in rows:eq(l.issue(r),"registered");eq(l.issue(r),"duplicate")
        eq(l.report()["issuedOnceCount"],14);eq(l.report()["knownReportedLastSampleTokenFields"],None);eq(l.report()["unknownOperationCount"],14)
        check("U02","all actual bindings first represented as fixture unknown (not zero); issuance replay not duplicated",l.report())
        # two independent arrival orders; true event frames are simply withheld/reordered by fixture.
        late_a=rows[0];late_b=rows[1]
        for r in rows[2:]:
            k=r["operationKey"];eq(l.ingest(k,r["terminalEvent"]),"waiting");eq(l.ingest(k,r["usageEvent"]),"attributed")
        eq(l.ingest(late_a["operationKey"],late_a["terminalEvent"]),"waiting")
        eq(l.ingest(late_b["operationKey"],late_b["usageEvent"]),"waiting")
        b=l.report();eq(b["unknownOperationCount"],2);eq(b["attributedCount"],12)
        check("U03","terminal-before-usage and usage-before-terminal remain unresolved, not prematurely counted",b)
        l=Ledger(p)
        try:l.ingest(late_a["operationKey"],late_a["usageEvent"],fail=True);raise AssertionError("expected injected rollback")
        except Fault:pass
        eq(l.report(),b)
        l=Ledger(p);eq(l.ingest(late_a["operationKey"],late_a["usageEvent"]),"attributed")
        eq(l.ingest(late_b["operationKey"],late_b["terminalEvent"]),"attributed")
        final=l.report();eq(final["unknownOperationCount"],0);eq(final["attributedCount"],14);eq(final["knownReportedLastSampleTokenFields"]["totalTokens"],evidence["observedFinalLastTokensTotal"])
        check("U04","rollback before delayed real counterpart commit, reopen and true terminal+usage atomically attributed once",{"before":b,"after":final})
        for r in rows:
            k=r["operationKey"];eq(l.ingest(k,r["terminalEvent"]),"duplicate");eq(l.ingest(k,r["usageEvent"]),"duplicate")
        eq(l.report(),final)
        check("U05","same 28 actual terminal/usage events replay after reopen, no duplicate attribution",{"duplicates":28,"unchanged":l.report()})
        mutate=copy.deepcopy(rows[0]["usageEvent"]);mutate["last"]["totalTokens"]+=1
        eq(l.ingest(rows[0]["operationKey"],mutate),"conflict");eq(l.ingest(rows[0]["operationKey"],mutate),"conflict")
        wrong=copy.deepcopy(rows[0]["terminalEvent"]);wrong["turnId"]=rows[1]["turnId"]
        eq(l.ingest(rows[0]["operationKey"],wrong),"conflict")
        eq(l.report(),final);eq(l.integrity()["conflictRows"],2)
        check("U06","fixture conflicting same key altered numeric value / wrong native turn preserved once; original real receipt not changed",{"conflictRows":2,"syntheticMutations":True,"totalsUnchanged":True})
        groups=sorted({r["runCandidate"] for r in rows});by={}
        for g in groups:
            rr=[x for x in rows if x["runCandidate"]==g];got=l.report(g);eq(got["issuedOnceCount"],len(rr));eq(got["knownReportedLastSampleTokenFields"]["totalTokens"],sum(x["usageEvent"]["last"]["totalTokens"] for x in rr));by[g]=got
        eq(sum(x["issuedOnceCount"] for x in by.values()),14)
        check("U07","different run candidate groups isolated attribution and dispatch count",by)
        g=rows[0]["runCandidate"];r=l.report(g);v=r["knownReportedLastSampleTokenFields"]["totalTokens"];n=r["issuedOnceCount"]
        eq(l.gate(g,max_dispatch=n),"block-known-dispatch-count")
        eq(l.gate(g,max_known_last=v),"block-known-reported-last-sample-limit")
        eq(l.gate(g,max_known_last=v+1),"allow-next-distinct-dispatch-under-explicit-candidate-policy")
        eq(l.gate(g,require_complete_or_hard=True),"block-unverifiable-completeness-or-hard-cap")
        check("U08","explicit candidate next-dispatch count and known observed last-token threshold, no complete/hard-cap claim",{"run":g,"knownLastTotal":v,"issued":n,"countGate":"block","matchedTokenThreshold":"block","largerSampleThreshold":"allow-next-distinct-only","strictCompleteOrHardCap":"block"})
        eq(l.integrity(),{"sqliteIntegrity":"ok","foreignKeys":0,"conflictRows":2})
        # independent DB preserves unresolved issuance without fabricating terminal amount.
        q=Ledger(Path(tmp)/"unknown.sqlite");q.init();q.issue(rows[0]);q.issue(rows[0]);g=rows[0]["runCandidate"]
        eq(q.report(g)["knownReportedLastSampleTokenFields"],None);eq(q.report(g)["unknownOperationCount"],1)
        eq(q.gate(g,max_dispatch=1),"block-known-dispatch-count")
        eq(q.gate(g,max_known_last=9999),"block-unresolved-usage");eq(q.gate(g,require_complete_or_hard=True),"block-unverifiable-completeness-or-hard-cap")
        eq(q.gate(g),"allow-next-distinct-dispatch-under-explicit-candidate-policy")
        check("U09","unknown remains null, admitted count remains verifiable; strict known-token or unprovable cap blocks next distinct dispatch; no limit not permission to replay unknown",{"report":q.report(g),"countGate":"block","knownLastLimitUnknown":"block","hardUnverifiable":"block","noLimit":"allow-next-distinct-only","unknownOriginalReplayNotIssuedAgain":True})
        eq(q.integrity(),{"sqliteIntegrity":"ok","foreignKeys":0,"conflictRows":0})
    result={"schema":"m17-usage-ledger-candidate-v1","scope":"actual read-only native records, fixture arrival/issuance order and SQLite ledger only; not production billing/enforcement","sqliteVersion":sqlite3.sqlite_version,"evidence":evidence,"checks":checks,"formalPassed":0,"actualModelCalls":0,"hardCostCapVerified":False}
    out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
    print("private DB trees removed:",not Path(tmp).exists())
if __name__=="__main__":run(Path(sys.argv[1]).resolve(),sys.argv[2])
