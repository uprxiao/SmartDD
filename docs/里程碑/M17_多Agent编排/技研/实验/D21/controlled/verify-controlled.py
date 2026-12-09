#!/usr/bin/env python3
"""Read only explicit D21-R2/R3 evidence JSON, never model calls or native HOME."""
import argparse
import json
from pathlib import Path
import re
import sys


def read(root, file):
    p=root/file
    return json.loads(p.read_text()) if p.is_file() else None


def check_r2(root):
    phases=[]
    for name in ("evidence","evidence-resume","evidence-resume2"):
        e=root/name
        if e.is_dir():
            phases.append((e,read(e,"result.json"),read(e,"setup.json")))
    if not phases:
        return {"status":"NOT_RUN","nativeTurns":0}
    recent,result,setup=phases[-1]
    checks={}
    completed=bool(result and result.get("ok"))
    starts=sum((r or {}).get("started",sum(x.get("event")=="native-start" for x in read(e,"events.json") or [])) for e,r,s in phases)
    checks["within_authorized_total_cap"]=0<starts<=12
    checks["all_phase_result_files_present"]=all(r is not None for e,r,s in phases)
    checks["original_stage_red_preserved"]=len(phases)==1 or bool(phases[0][1] and not phases[0][1].get("ok"))
    checks["all_terminated_native_process_groups_drained"]=all(
        r is not None and r.get("drains") and all(x["processState"]=="stopped" and x["drained"] for x in r["drains"])
        for e,r,s in phases
    )
    vs=read(recent,"versions.json") or []
    rv=read(recent,"reviews.json") or []
    m14=read(recent,"m14-ledger.json") or {}
    cand=read(recent,"candidate-ledger.json") or {}
    methods=read(recent,"method-evidence.json") or []
    checked_turns={x["turnId"] for x in methods if x.get("pass")}
    tool_batches=read(recent,"tools.json") or []
    tools_by_turn={x['turnId']:x['items'] for x in tool_batches}
    checks["four_distinct_native_author_versions"]=len(vs)==4 and len({x["sha"] for x in vs})==4 and all(
        re.fullmatch(r"[0-9a-f]{40}|[0-9a-f]{64}",x["sha"]) and any(c.get("author")==setup["author"] for c in x["nativeCommits"])
        and x["oracleStatus"]==1 and x["oracle"]["pass"] is False for x in vs
    )
    checks["same_original_native_session"]=len(vs)==4 and len({x["binding"]["native_id"] for x in vs})==1
    if len(phases)>1 and vs:
        old=read(recent,"old-red-boundary.json") or {}
        checks["same_original_native_session"] &= old.get("oldAuthorBinding",{}).get("native_id")==vs[0]["binding"]["native_id"]
    checks["four_real_configured_reviews_exact_sha"]=len(rv)==4 and len(vs)==4 and len({x["turnId"] for x in rv})==4 and all(
        r["sourceKind"]=="system" and r["reviewer"]==setup["reviewer"] and r["response"]["verdict"]=="FAIL" and r["response"]["sha"]==v["sha"] and r["receipt"]["failCount"]==i
        for i,(r,v) in enumerate(zip(rv,vs),1)
    )
    checks["author_reviewer_method_receipts"]=len(vs)==4 and len(rv)==4 and all(x["turnId"] in checked_turns for x in vs+rv)
    checks['author_real_unittest_results']=len(vs)==4 and all(any(
        i.get('type')=='command_execution' and 'unittest' in json.dumps(i.get('payload',{}),ensure_ascii=False)
        and re.search(r'Ran [0-9]+ tests?|FAILED \(failures=',json.dumps(i.get('payload',{}),ensure_ascii=False))
        for i in tools_by_turn.get(x['turnId'],[])
    ) for x in vs)
    turns={t["turn_id"]:t for t in m14.get("turns",[])}
    checks["actual_terminal_receipts_and_original_system_rework"]=len(vs)==4 and len(rv)==4 and all(
        turns.get(x["turnId"],{}).get("status")=="completed" for x in vs+rv
    ) and all(x["sourceKind"]=="system" for x in vs[1:])
    attempts=m14.get('attempts',[])
    accepted_ids={x['attemptId'] for x in vs}
    checks['no_extra_candidate_attempt_after_fourth']=len(vs)==4 and len(accepted_ids)==4 and len(attempts)==4+(result or {}).get('priorInfraAttempts',0) and accepted_ids.issubset({x['attempt_id'] for x in attempts})
    checks["fourth_fault_no_fifth_business_review"]=len(rv)==4 and len(vs)==4 and rv[-1]["receipt"]["state"]=="fault" and len(cand.get("tickets",[]))==1 and cand["tickets"][0]["state"]=="fault" and not any(
        q["state"] in ("queued","active","unknown") for q in cand.get("queue",[])
    ) and len(m14.get("delegations",[]))==1
    # Preserve original harness failure. Read the actually completed leader's text
    # and decode only a valid JSON suffix that consumes the remainder (not a guessed
    # substitute). The preamble is retained and must explicitly deny delivery.
    leader_result=(result or {}).get("summary") or {}
    leader_text=leader_result.get("text","")
    leader_json=leader_result.get("parsed")
    if leader_json is None:
        decoder=json.JSONDecoder()
        for i,c in enumerate(leader_text):
            if c!="{":continue
            try:
                obj,end=decoder.raw_decode(leader_text[i:])
                if isinstance(obj,dict) and not leader_text[i+end:].strip() and set(obj)>={"status","fail_count","delivered","summary"}:
                    leader_json=obj
            except ValueError:
                pass
    fault_turns=[t for t in turns.values() if t.get("client_input_id")=="d21-r2-fault-summary"]
    checks["final_leader_did_not_claim_delivery"]=bool(
        leader_json and leader_json.get("status")=="execution_fault" and leader_json.get("fail_count")==4 and leader_json.get("delivered") is False
        and len(fault_turns)==1 and fault_turns[0]["status"]=="completed" and fault_turns[0]["source_kind"]=="system"
        and "未交付" in leader_text
    )
    checks["expired_prior_review_evidence"]=len(rv)==4 and len(vs)==4 and all(
        any(r.get("sha")==x["sha"] and r.get("state")=="expired" and r.get("verdict")=="FAIL" for r in cand.get("reviews",[]))
        for x in vs[:3]
    )
    if len(phases)>1:
        original=read(phases[0][0],"m14-ledger.json") or {}
        first_red=[t for t in original.get("turns",[]) if t.get("status")=="failed" and t.get("source_kind")=="delegation"]
        checks["original_failed_native_receipt_preserved"]=len(first_red)==1 and turns.get(first_red[0]["turn_id"],{}).get("status")=="failed"
    checks["original_repository_unchanged"]=bool(result and result.get("originalBaseline")==result.get("originalHead"))
    checks["no_native_work_remaining"]=bool(turns) and not any(t.get("status") in ("accepted","started","dispatching") for t in turns.values())
    parsed_suffix_reconciled=not completed and bool(result and result.get("fatal") is None and "expected undefined to be 'execution_fault'" in (result.get("error") or "") and leader_result.get("parsed") is None and checks["final_leader_did_not_claim_delivery"])
    status="PASS" if completed and all(checks.values()) else "PASS_RECONCILED" if parsed_suffix_reconciled and all(checks.values()) else "PARTIAL_OR_FAIL"
    return {"status":status,
            "nativeTurns":starts,"latestEvidence":str(recent),"nativeAuthorVersions":len(vs),"nativeReviewReceipts":len(rv),
            "checks":checks,"driverPass":completed,"leaderJsonSuffix":leader_json,
            "sourceHarnessError":(result or {}).get("error"),"reconciledWithoutNewModelCalls":parsed_suffix_reconciled,
            "scope":"controlled host actor on live M14 parent; no main autonomy credit"}


def check_r3(root):
    e=root/"evidence"; r=read(e,"result.json")
    if not r:return {"status":"NOT_RUN","nativeTurns":0}
    expired=read(e,"expired.json") or {}; final=r["ledger"]; old=(r["oldUpstream"],r["oldDownstream"]); new=(r["newUpstream"],r["newDownstream"])
    checks={
        "real_commit_identity_distinct":all(re.fullmatch(r"[0-9a-f]{40}|[0-9a-f]{64}",x) for x in old+new) and old[0]!=new[0] and old[1]!=new[1],
        "actual_strict_failure":expired.get("strictFailure",{}).get("status")==1 and expired.get("invalidated")==["downstream"] and expired.get("oldDownstreamCannotIntegrate"),
        "old_current_review_expired":all(any(x["ticket"]==t and x["sha"]==s and x["verdict"]=="PASS" and x["state"]=="expired" for x in final["reviews"]) for t,s in zip(("upstream","downstream"),old)),
        "new_dependency_record":next(x for x in final["tickets"] if x["ticket"]=="downstream")["startInputs"]["ticket:upstream"]==new[0],
        "unrelated_preserved":r["unrelatedUnchanged"] and len([x for x in final["reviews"] if x["ticket"]=="unrelated"])==1,
        "final_integrated_oracle":r["oracle"]["status"]==0 and r["oracle"]["result"]["pass"] and all(t["state"]=="integrated" for t in final["tickets"]),
    }
    return {"status":"PASS_DETERMINISTIC_ONLY" if r["pass"] and all(checks.values()) else "FAIL",
            "nativeTurns":0,"checks":checks,"scope":"actual Git + independent Python fixture only; no real model/reviewer/lease"}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--r2-root",type=Path)
    p.add_argument("--r3-root",type=Path)
    p.add_argument("--require-complete",action="store_true")
    a=p.parse_args()
    result={}
    if a.r2_root:result["R2"]=check_r2(a.r2_root)
    if a.r3_root:result["R3"]=check_r3(a.r3_root)
    print(json.dumps(result,ensure_ascii=False,indent=2))
    ok=bool(result) and all(v["status"] in ("PASS","PASS_RECONCILED","PASS_DETERMINISTIC_ONLY") for v in result.values())
    return 1 if a.require_complete and not ok else 0

if __name__=="__main__":
    sys.exit(main())
