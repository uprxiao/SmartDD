# Read only exact DEV113 manifest paths and one required base file. No config,
# live directories, auth data, actual role text extraction, or DB reads.
import hashlib,json, pathlib
cwd=pathlib.Path("/Users/liubu/hx/4.uprxiao/SmartDD")
private=pathlib.Path("/private/tmp/wy115-qualification-a.Pz8BUm/repo")
manifest=(cwd/"docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV113_20261209/source/DEV113-source-manifest.json").read_bytes()
sha=lambda b:hashlib.sha256(b).hexdigest()
o=json.loads(manifest)
assert sha(manifest)=="e0f093444a54fd90f6e0783cc7897e7268187c0f3d5933eae837f7d7fa44b2db" and len(o["overlay"])+len(o["approvedAssets"])==387
assert o["head"]=="e62c1a7f1a3d3fcc32801f173ac6860bd860e055"
out={"manifestSha256":sha(manifest),"base":o["head"],"expectedPaths":387,"currentExact":0,"privateCopiedExact":0,"currentMismatch":[],"privateMismatch":[],"privateNotCopied":[]}
for row in o["overlay"]+o["approvedAssets"]:
  p=row["path"];want=row["sha256"]
  assert not pathlib.PurePath(p).is_absolute() and ".." not in pathlib.PurePath(p).parts
  if not (cwd/p).is_file() or sha((cwd/p).read_bytes())!=want:out["currentMismatch"].append(p)
  else:out["currentExact"]+=1
  if not (private/p).is_file():out["privateNotCopied"].append(p)
  elif sha((private/p).read_bytes())!=want:out["privateMismatch"].append(p)
  else:out["privateCopiedExact"]+=1
p="docs/里程碑/M12_浏览器自动化/技研/命令映射/exec-allowlist.json"
want="f9d78134e5d40a8e905c537ae31f742439fefff3fb940cb1ef623a24f1df4d63"
out["baseRequiredAllowlist"]={"path":p,"baseHeadReadOnlySha256":want,"currentSHA":sha((cwd/p).read_bytes()),"privateSHA":sha((private/p).read_bytes())}
assert not out["currentMismatch"] and not out["privateMismatch"]
assert all(out["baseRequiredAllowlist"][k]==want for k in ("currentSHA","privateSHA"))
print(json.dumps(out,ensure_ascii=False,indent=2))
