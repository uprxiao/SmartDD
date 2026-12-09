#!/usr/bin/env python3
"""Read only allowlisted session/model metadata and already scrubbed model usage for completed private D21-R2."""
import argparse
import hashlib
import json
from pathlib import Path
from collections import Counter, defaultdict
import sys


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path,required=True)
    a=p.parse_args()
    root=a.root.resolve(strict=True)
    assert str(root).startswith("/private/tmp/willyou-d21-r2-")
    phases=["evidence","evidence-resume","evidence-resume2"]
    final=root/phases[-1]
    ledger=json.loads((final/"m14-ledger.json").read_text())
    setup=json.loads((final/"setup.json").read_text())
    tasks={t["task_id"]:json.loads(t["selection_json"]) for t in ledger["tasks"]}
    runs={r["run_id"]:r for r in ledger["runs"]}
    bindings={b["binding_id"]:b for b in ledger["bindings"]}
    starts=[]
    for phase in phases:
        starts.extend(x for x in json.loads((root/phase/"events.json").read_text()) if x["event"]=="native-start")
    assert len(starts)==len({x["runId"] for x in starts})==11
    by_member=Counter(x["member"] for x in starts)
    by_engine=Counter(runs[x["runId"]]["driver_id"] for x in starts)
    statuses=Counter(t["status"] for t in ledger["turns"] if t.get("run_id") in {x["runId"] for x in starts})
    facts=[]
    for b in bindings.values():
        native=b.get("native_id")
        profile=b["profile_id"]
        assert native and b.get("native_confirmed_at")
        paths=[q for q in (root/"homes"/profile).rglob("*.jsonl") if native in q.name]
        assert len(paths)==1,(profile,native,len(paths))
        q=paths[0]
        models=set();ids=set();versions=set();effort=set();providers=set();count=0;synthetic=0;cwd=set()
        for line in q.open():
            try:o=json.loads(line)
            except ValueError:continue
            if o.get("type")=="assistant":
                if not o.get("isSidechain",False):
                    m=o.get("message",{}).get("model")
                    if m=="<synthetic>":synthetic+=1
                    elif m:models.add(m)
                    if o.get("sessionId"):ids.add(o["sessionId"])
                    if o.get("version"):versions.add(o["version"])
                    if o.get("effort") is not None and isinstance(o["effort"],str):effort.add(o["effort"])
                    if o.get("cwd"):cwd.add(o["cwd"])
                    count+=1
            elif o.get("type")=="session_meta":
                f=o.get("payload",{})
                if f.get("session_id") or f.get("id"):ids.add(f.get("session_id") or f["id"])
                if f.get("cli_version"):versions.add(f["cli_version"])
                if f.get("model_provider"):providers.add(f["model_provider"])
                if f.get("cwd"):cwd.add(f["cwd"])
            elif o.get("type")=="turn_context":
                f=o.get("payload",{})
                if f.get("model"):models.add(f["model"])
        expected=tasks[b["task_id"]]["model"]
        assert native in ids and models=={expected},(profile,native,models,expected)
        assert all(str(Path(x).resolve()).startswith(str(root)+"/") for x in cwd)
        facts.append({"profileId":profile,"driverId":b["driver_id"],"taskId":b["task_id"],"bindingId":b["binding_id"],"actualNativeId":native,
                      "confirmedAt":b["native_confirmed_at"],"nativeJournalRelativePath":str(q.relative_to(root)),"nativeJournalSha256":hashlib.sha256(q.read_bytes()).hexdigest(),
                      "observedModels":sorted(models),"nativeVersions":sorted(versions),"providerIds":sorted(providers),"effortValuesIfReported":sorted(effort),"matchingAssistantFrames":count,"explicitSyntheticLifecycleAssistantFrames":synthetic,"sessionIdMatches":True,"modelMatches":True})
    usage=[]
    for phase in phases:
        usage.extend(json.loads((root/phase/"usage.json").read_text()))
    codex_latest={}
    claude_latest={}
    for e in usage:
        r=e["runId"];payload=e["payload"]
        if "tokenUsage" in payload:
            native=payload["threadId"];codex_latest[native]=payload["tokenUsage"]["total"]
        elif "usage" in payload and payload["usage"]:
            u=payload["usage"]
            # SDK can first emit a zero-result lifecycle frame. An interrupted
            # run with only this frame does not supply a terminal usage receipt.
            if any(u.get(k,0)>0 for k in ("input_tokens","cache_read_input_tokens","cache_creation_input_tokens","output_tokens")):
                claude_latest[r]={k:u.get(k,0) for k in ("input_tokens","cache_read_input_tokens","cache_creation_input_tokens","output_tokens")}
                claude_latest[r]["thinking_tokens_subset_of_output"]=u.get("output_tokens_details",{}).get("thinking_tokens",0)
    codex_total=sum(v.get("totalTokens",0) for v in codex_latest.values())
    assert len(codex_latest)==1
    claude_total=Counter()
    for u in claude_latest.values():claude_total.update(u)
    claude_runs=[r for r in runs if runs[r]["driver_id"]=="claude-sdk" and r in {e["runId"] for e in starts}]
    missing=[r for r in claude_runs if r not in claude_latest]
    result={"nativeTurns":len(starts),"byMember":dict(by_member),"byEngine":dict(by_engine),"terminalStatus":dict(statuses),
            "identity":{"nativeBindingCount":len(facts),"allSessionsMatched":True,"allModelsMatched":True,"rows":facts},
            "usage":{"codexLatestCumulativeTotalTokens":codex_total,"codexThreadCount":len(codex_latest),"claudeRunsWithTerminalUsage":len(claude_latest),"claudeKnownTotalsFields":dict(claude_total),
                     "claudeKnownSumUncachedCacheReadCacheCreationOutput":sum(claude_total[k] for k in ("input_tokens","cache_read_input_tokens","cache_creation_input_tokens","output_tokens")),
                     "claudeMissingTerminalUsageRunIds":missing,
                     "scope":"Codex latest cumulative per native thread (deduplicated), Claude last nonzero result usage per run; thinking_tokens already subset of output, initial failed run missing terminal usage; not HTTP count or vendor physical attestation/billing"}}
    print(json.dumps(result,ensure_ascii=False,indent=2))
    return 0

if __name__=="__main__":
    sys.exit(main())
