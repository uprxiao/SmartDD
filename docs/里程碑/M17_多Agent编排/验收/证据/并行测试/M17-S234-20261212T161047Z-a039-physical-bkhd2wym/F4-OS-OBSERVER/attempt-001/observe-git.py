"""Read only the exact disposable Git repositories named by the A039 F4 test."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import time


ROOT=Path("/private/tmp/willyou-a039-physical.bkhd2wym")
GIT="/usr/bin/git"
STAGES={
    ("complete-current-lineage","v1-failed"),("complete-current-lineage","v2-passed"),
    ("complete-current-lineage","positive-before"),("complete-current-lineage","positive-after"),
    ("incomplete-lineage","v1-failed"),("incomplete-lineage","v2-passed"),
    ("incomplete-lineage","negative-before"),("incomplete-lineage","negative-after"),
}
PATHS=("initial-only.txt","local.txt","untracked.txt")
HEX=re.compile(r"^[0-9a-f]{40}(?:[0-9a-f]{24})?$")


def digest(data):
    return hashlib.sha256(data).hexdigest()


def as_file(p):
    s=p.lstat()
    assert stat.S_ISREG(s.st_mode) and p.resolve(strict=True)==p
    assert s.st_uid==os.getuid() and s.st_size<2_000_000
    return s


def stamp(p):
    s=p.lstat()
    assert p.resolve(strict=True)==p and not p.is_symlink() and s.st_uid==os.getuid()
    return {"path":str(p),"device":s.st_dev,"inode":s.st_ino,"mode":stat.S_IMODE(s.st_mode)}


def file_probe(p,body=False):
    s=as_file(p)
    data=p.read_bytes()
    assert len(data)==s.st_size
    values={**stamp(p),"sha256":digest(data),"bytes":len(data),"mtimeNs":s.st_mtime_ns}
    if body:
        assert len(data)<1024
        values["base64"]=base64.b64encode(data).decode("ascii")
    return values


def within(p,base):
    assert p.is_absolute() and p.is_relative_to(base) and p.resolve(strict=True)==p
    assert not p.is_symlink()
    return p


def parse_reflog(raw):
    pairs=[]
    for line in raw.splitlines():
        header,_,subject=line.partition(b"\t")
        fields=header.split(b" ",2)
        assert len(fields)==3 and all(HEX.fullmatch(x.decode("ascii")) for x in fields[:2])
        pairs.append({"before":fields[0].decode("ascii"),"after":fields[1].decode("ascii"),"subject":subject.decode("utf8")})
    assert pairs
    return pairs


def snapshot(request):
    assert set(request)=={"mode","phase","fixture","project","author","receiver","base","v1","v2","facts"}
    assert (request["mode"],request["phase"]) in STAGES
    tmp=within(Path(os.environ["TMPDIR"]),ROOT)
    assert tmp.name=="tmp"
    fixture=within(Path(request["fixture"]),tmp)
    assert fixture.parent==tmp and re.fullmatch(r"wy-plan-[a-zA-Z0-9]+",fixture.name)
    assert stamp(fixture)["mode"]==0o700
    registered=within(Path(request["project"]),fixture)
    author=within(Path(request["author"]),fixture)
    receiver=within(Path(request["receiver"]),fixture) if request["receiver"] else None
    for key in ("base","v1","v2"):
        assert request[key] is None or HEX.fullmatch(request[key]),key
    assert request["base"] and request["v1"]
    invoked=[]
    git_env={"PATH":"/usr/bin:/bin","HOME":os.environ["HOME"],"TMPDIR":str(tmp),"LANG":"C",
             "GIT_CONFIG_NOSYSTEM":"1","GIT_CONFIG_GLOBAL":"/dev/null","GIT_TERMINAL_PROMPT":"0",
             "GIT_NO_LAZY_FETCH":"1","GIT_NO_REPLACE_OBJECTS":"1","GIT_ALLOW_PROTOCOL":"","GIT_OPTIONAL_LOCKS":"0"}

    def git(cwd,*args,binary=False):
        # All args below are built from fixed commands, in-root paths and full SHAs.
        out=subprocess.run([GIT,"--no-optional-locks","--no-pager","-c","core.hooksPath=/dev/null",
                            "-c","core.fsmonitor=false","-c","core.untrackedCache=false","-C",str(cwd),*args],
                           env=git_env,timeout=4,check=True,capture_output=True)
        invoked.append({"query":args[0],"exitCode":out.returncode,"stderrBytes":len(out.stderr)})
        return out.stdout if binary else out.stdout.decode("utf8").strip()

    def inspect_repo(p,base):
        assert git(p,"rev-parse","--show-toplevel")==str(p)
        branch=git(p,"symbolic-ref","HEAD")
        assert branch.startswith("refs/heads/") and ".." not in branch
        git_dir=within(Path(git(p,"rev-parse","--absolute-git-dir")),fixture)
        common=within(Path(git(p,"rev-parse","--path-format=absolute","--git-common-dir")),fixture)
        index=within(Path(git(p,"rev-parse","--path-format=absolute","--git-path","index")),git_dir)
        log=within(Path(git(p,"rev-parse","--path-format=absolute","--git-path","logs/"+branch)),common)
        raw=log.read_bytes()
        pairs=parse_reflog(raw)
        head=git(p,"rev-parse","--verify","HEAD^{commit}")
        ids=git(p,"rev-list","--reverse",base+"..HEAD").splitlines()
        stages=git(p,"ls-files","--stage","-z",binary=True).decode("utf8").split("\0")[:-1]
        assert all(row.split("\t")[-1] in PATHS for row in stages)
        staged={}
        for row in stages:
            meta,name=row.split("\t",1)
            _mode,blob,stage=meta.split()
            assert stage=="0" and HEX.fullmatch(blob)
            data=git(p,"cat-file","blob",blob,binary=True)
            staged[name]={"oid":blob,"sha256":digest(data),"base64":base64.b64encode(data).decode("ascii")}
        return {"directory":stamp(p),"gitDir":stamp(git_dir),"common":stamp(common),"head":head,"branch":branch,
                "tree":git(p,"rev-parse","HEAD^{tree}"),
                "lineage":[{"oid":i,"parents":git(p,"show","-s","--format=%P",i).split(),
                            "paths":git(p,"diff-tree","--no-commit-id","--name-only","-r",i).splitlines()} for i in ids],
                "index":file_probe(index),"staged":staged,
                "files":{name:file_probe(p/name,True) for name in PATHS if (p/name).exists()},
                "status":git(p,"status","--porcelain=v1","--untracked-files=all").splitlines(),
                "branchReflog":{"physical":file_probe(log),"last":pairs[-1],"entryCount":len(pairs)}}

    def committed(p,rev):
        if not rev:return None
        result={}
        method=git(p,"rev-parse","--show-object-format")
        assert method in ("sha1","sha256")
        for leaf in ("initial-only.txt","local.txt"):
            oid=git(p,"rev-parse","--verify",rev+":"+leaf)
            data=git(p,"cat-file","blob",oid,binary=True)
            assert hashlib.new(method,b"blob "+str(len(data)).encode()+b"\x00"+data).hexdigest()==oid
            result[leaf]={"oid":oid,"sha256":digest(data),"base64":base64.b64encode(data).decode("ascii")}
        return result

    registr=inspect_repo(registered,request["base"])
    writer=inspect_repo(author,request["base"])
    producer=inspect_repo(receiver,request["base"]) if receiver else None
    common=Path(registr["common"]["path"])
    assert writer["common"]==registr["common"]
    assert producer is None or producer["common"]==registr["common"]
    object_root=within(common/"objects",common)
    files=sorted(p for p in object_root.rglob("*") if p.is_file())
    assert len(files)<80
    objects={str(obj.relative_to(object_root)):file_probe(obj) for obj in files}
    refs=git(registered,"for-each-ref","--format=%(refname) %(objectname)").splitlines()
    shared={"refs":refs,"objects":objects}
    sealed={"v1":committed(author,request["v1"]),"v2":committed(author,request["v2"])}
    return {"observer":{"pid":os.getpid(),"parentPid":os.getppid(),"euid":os.geteuid(),"executable":sys.executable,
                        "gitExecutable":GIT,"gitPhysicalExecutable":str(Path(GIT).resolve()),"readOnlyGitCalls":invoked,
                        "endedAtNs":time.time_ns(),"shell":False},
            "phase":request["phase"],"mode":request["mode"],"fixture":str(fixture),"facts":request["facts"],
            "base":request["base"],"v1":request["v1"],"v2":request["v2"],
            "registeredProject":registr,"author":writer,"receiver":producer,"shared":shared,
            "committed":sealed}


if __name__=="__main__":
    assert sys.argv[1:]==["--snapshot"] and ROOT.resolve()==ROOT
    request=json.load(sys.stdin)
    json.dump(snapshot(request),sys.stdout,ensure_ascii=False,sort_keys=True)
    print()
