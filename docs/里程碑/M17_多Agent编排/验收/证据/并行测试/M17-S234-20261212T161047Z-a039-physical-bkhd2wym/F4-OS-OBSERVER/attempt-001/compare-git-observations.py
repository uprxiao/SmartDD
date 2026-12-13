"""Cross-check independent OS evidence after both isolated F4 fixtures stop."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import sys


ROOT=Path("/private/tmp/willyou-a039-physical.bkhd2wym")
FROZEN=Path("/private/tmp/willyou-private-git-build.v4juhsz4/package-verification.json")
MODES={"complete-current-lineage":("v1-failed","v2-passed","positive-before","positive-after"),
       "incomplete-lineage":("v1-failed","v2-passed","negative-before","negative-after")}
READS={"rev-parse","symbolic-ref","rev-list","ls-files","cat-file","show","diff-tree","status","for-each-ref"}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def verified_file(p):
    assert p.is_file() and p.resolve(strict=True)==p and not p.is_symlink()
    data=p.read_bytes()
    return data,sha(data)


def exact_bytes(item):
    result=base64.b64decode(item["base64"],validate=True)
    assert sha(result)==item["sha256"]
    return result


def clean_fixture_gone(receipt,folder):
    fixture=Path(receipt["fixture"])
    assert fixture.parent==folder/"tmp" and fixture.name.startswith("wy-plan-")
    assert not fixture.exists()


def root_contents(snapshot):
    d=snapshot["registeredProject"]
    assert d["branch"]=="refs/heads/main" and d["head"]==snapshot["base"]
    assert d["status"]==["MM local.txt","?? untracked.txt"]
    assert exact_bytes(d["staged"]["local.txt"])==b"registered staged user change\n"
    assert exact_bytes(d["files"]["local.txt"])==b"registered unstaged user change\n"
    assert exact_bytes(d["files"]["untracked.txt"])==b"ordinary untracked user file\n"
    assert set(d["files"])=={"untracked.txt","local.txt"}


def lineage(at,v1,v2,base):
    assert at["head"]==v2 and at["lineage"]==[
        {"oid":v1,"parents":[base],"paths":["initial-only.txt","local.txt"]},
        {"oid":v2,"parents":[v1],"paths":["local.txt"]},
    ]
    assert at["directory"]["mode"]==0o700 and at["status"]==[]


def check_review_pair(samples,i):
    first,second=samples[:2]
    v1,v2,base=second["v1"],second["v2"],second["base"]
    assert first["v1"]==v1 and first["base"]==base and first["v2"] is None
    assert first["author"]["head"]==v1 and first["author"]["lineage"]==[
        {"oid":v1,"parents":[base],"paths":["initial-only.txt","local.txt"]}]
    for key in ("directory","gitDir","common","branch"):
        assert first["author"][key]==second["author"][key]
    assert first["author"]["directory"]["mode"]==0o700
    assert first["author"]["status"]==[]
    assert first["author"]["branchReflog"]["last"]["after"]==v1
    assert second["author"]["branchReflog"]["last"]["before"]==v1
    assert second["author"]["branchReflog"]["last"]["after"]==v2
    assert first["registeredProject"]==second["registeredProject"]
    lineage(second["author"],v1,v2,base)
    assert first["committed"]["v1"]==second["committed"]["v1"]
    original=second["committed"]["v1"]
    current=second["committed"]["v2"]
    assert original["initial-only.txt"]==current["initial-only.txt"]
    assert exact_bytes(current["initial-only.txt"])==b"Required initial feature retained verbatim\n"
    assert exact_bytes(original["local.txt"])==b"feature-output=0\n"
    assert exact_bytes(current["local.txt"])==b"feature-output=1\n"
    for s,expected,status in [(first,i[0],7),(second,i[1],0)]:
        assert s["facts"]=={"decisionId":expected["review"]["decision"]["id"],"oracleExit":status,
                             "verdict":expected["review"]["decision"]["verdict"]}
        assert s["author"]["head"]==expected["review"]["oracle"]["commit"]==expected["commit"]
    assert first["receiver"] is second["receiver"] is None
    return v1,v2,base


def main(label):
    assert ROOT.resolve()==ROOT and re.fullmatch(r"[a-z0-9-]+",label)
    folder=ROOT/label
    assert folder.resolve(strict=True)==folder
    manifest=verified_file(FROZEN)[1]
    assert manifest=="e801e1e9e63bf31d4610bc338bd7a826523299fb84f1ed49db810182ea6cb994"
    observed={}
    source_hashes={}
    all_pids=set()
    all_fixtures=set()
    all_counts=0
    for mode,stages in MODES.items():
        samples=[]
        for phase in stages:
            f=folder/"os"/(mode+"--"+phase+".json")
            raw,source_hashes[str(f.relative_to(folder))]=verified_file(f)
            outer=json.loads(raw)
            assert outer["mode"]==mode and outer["phase"]==phase
            assert sha(outer["stdout"].encode())==outer["stdoutSha256"] and not outer["stderr"]
            status=outer["closed"]
            assert status["status"]==0 and status["signal"] is None and status["error"] is None
            one=json.loads(outer["stdout"])
            assert one["mode"]==mode and one["phase"]==phase
            obs=one["observer"]
            pid=obs["pid"]
            assert pid==status["pid"] and pid not in all_pids and obs["parentPid"]==status["parentPid"]
            assert pid!=obs["parentPid"] and pid>1 and obs["euid"]==os.geteuid()
            assert obs["gitExecutable"]=="/usr/bin/git" and obs["executable"]==sys.executable and not obs["shell"]
            calls=obs["readOnlyGitCalls"]
            assert len(calls)>15 and all(c["query"] in READS and c["exitCode"]==0 for c in calls)
            all_counts+=len(calls)
            all_pids.add(pid)
            clean_fixture_gone(one,folder)
            if samples:
                assert samples[-1]["observer"]["endedAtNs"]<obs["endedAtNs"]
                assert samples[-1]["fixture"]==one["fixture"]
            samples.append(one)
        assert samples[0]["fixture"] not in all_fixtures
        all_fixtures.add(samples[0]["fixture"])
        host=folder/("lineage.json."+mode)
        host_before=folder/("lineage.json."+mode+".v1-failed")
        host_after=folder/("lineage.json."+mode+".v2-passed")
        refs=[]
        for f in (host,host_before,host_after):
            raw,source_hashes[str(f.relative_to(folder))]=verified_file(f)
            refs.append(json.loads(raw))
        v1,v2,base=check_review_pair(samples,refs[1:])
        _,second,pre,post=samples
        assert (pre["v1"],pre["v2"],pre["base"])==(post["v1"],post["v2"],post["base"])==(v1,v2,base)
        assert pre["author"]==second["author"]==post["author"]
        assert pre["registeredProject"]==post["registeredProject"]
        assert second["committed"]==pre["committed"]==post["committed"]
        root_contents(pre)
        root_contents(post)
        assert pre["receiver"]["directory"]==post["receiver"]["directory"]
        assert pre["receiver"]["gitDir"]==post["receiver"]["gitDir"]
        assert pre["receiver"]["directory"]["inode"]!=pre["author"]["directory"]["inode"]
        assert pre["receiver"]["directory"]["mode"]==0o700 and pre["receiver"]["branch"]==post["receiver"]["branch"]
        assert post["receiver"]["status"]==[]
        host=refs[0]
        if mode=="complete-current-lineage":
            after=post["receiver"]
            lineage(after,v1,v2,base)
            assert pre["receiver"]["head"]==base and pre["receiver"]["lineage"]==[]
            assert after["tree"]==post["author"]["tree"]
            for name,record in post["committed"]["v2"].items():
                assert exact_bytes(after["files"][name])==exact_bytes(record)==exact_bytes(post["author"]["files"][name])
                assert after["staged"][name]["oid"]==record["oid"]
            op=host["receipt"]["operationId"]
            assert post["facts"]["operationId"]==op and host["lineage"]==[v1,v2]
            assert after["branchReflog"]["entryCount"]==pre["receiver"]["branchReflog"]["entryCount"]+1
            last=after["branchReflog"]["last"]
            assert last=={"before":base,"after":v2,"subject":"WillYou-Integration: "+op}
            assert pre["shared"]["objects"]==post["shared"]["objects"]
            old_refs,new_refs=(dict(x.rsplit(" ",1) for x in s["shared"]["refs"]) for s in (pre,post))
            branch=after["branch"]
            assert old_refs[branch]==base and new_refs[branch]==v2
            assert {k:v for k,v in old_refs.items() if k!=branch}=={k:v for k,v in new_refs.items() if k!=branch}
            observed[mode]={"base":base,"lineage":[v1,v2],"originalProjectPreserved":True,"originalAuthorPreserved":True,
                            "receiver":after["directory"],"receiverRef":branch,"firstOnlyBlob":post["committed"]["v1"]["initial-only.txt"]["oid"],
                            "v2Delta":after["lineage"][1]["paths"],"finalPaths":sorted(after["files"]),
                            "casReflog":last,"sameBytesAsExactAuthorV2":True}
        else:
            assert pre["receiver"]==post["receiver"] and pre["shared"]==post["shared"]
            assert pre["receiver"]["tree"]==post["author"]["tree"]
            fake=pre["receiver"]["head"]
            assert pre["receiver"]["lineage"]==[{"oid":fake,"parents":[base],"paths":["initial-only.txt","local.txt"]}]
            assert fake not in (v1,v2) and fake==host["nonqualifyingHead"]
            assert host["physicalEffects"]==host["actualApplied"]==0
            assert post["facts"]["operationId"]==host["retainedIntent"]["operationId"]
            assert post["facts"]["reason"]==host["refused"]
            observed[mode]={"base":base,"realLineage":[v1,v2],"sameFinalTreeButDifferentHistory":fake,
                            "blockingReason":host["refused"],"unchangedAllPhysicalSurfaces":True,"noEffect":True,
                            "retainedOriginalIntent":host["retainedIntent"]["operationId"]}
    assert len(all_pids)==8 and len(all_fixtures)==2
    for pid in all_pids:
        try:
            os.kill(pid,0)
        except ProcessLookupError:
            continue
        raise AssertionError(f"Original observer PID still present or reused during cleanup check: {pid}")
    return {"case":"M17-A039","run":"S234","frozenManifestSha256":manifest,
            "independentSystemGit":"actual OS Git in separate Python subprocesses","observed":observed,
            "observerCount":len(all_pids),"observerPids":sorted(all_pids),"allOriginalObserversExitedNormally":True,
            "allFixtureDirectoriesRemovedByOriginalTestTeardown":True,"gitReadsExitedNormally":all_counts,
            "sourceHashes":source_hashes,"controlledBoundaries":["declared F4 reviewer choices and transport","actual source-based local role gates and SQLite",
                "no real App, provider, operating-system native author or credential used"]}


if __name__=="__main__":
    assert len(sys.argv)==2
    print(json.dumps(main(sys.argv[1]),ensure_ascii=False,indent=2))
