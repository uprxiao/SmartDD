#!/usr/bin/env python3
"""Only invoke after coordinator explicitly freezes DEV100 candidate and supplies its manifest SHA.
Copies immutable candidate to the unique private test root; never reads any business data.
"""
import hashlib,json,os,pathlib,re,shutil,stat,sys
P=pathlib.Path('/private/tmp/willyou-a028-green-prep-xk38qujp')
C=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS/DEV100-supplement-source')
DEP=pathlib.Path('/Users/liubu/hx/4.uprxiao/SmartDD/node_modules')
BASE=C.parent
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def demand(q,m):
    if not q:raise SystemExit(m)

def regular(root,path):
    demand(isinstance(path,str),'relative path required')
    rel=pathlib.PurePosixPath(path)
    demand(not rel.is_absolute() and '..' not in rel.parts and all(x not in ('.git','.agents','.codex','node_modules','userData') for x in rel.parts),'unsafe manifest path')
    f=root.joinpath(*rel.parts)
    demand(f.resolve()==f and f.is_file() and not f.is_symlink(),'manifest source not regular canonical file')
    return f

def tree(root):
    files={}
    for d,ds,fs in os.walk(root,followlinks=False):
        directory=pathlib.Path(d)
        for name in list(ds):
            v=directory/name
            if v==root/'node_modules':
                demand(v.is_symlink() and v.resolve()==DEP,'dependency source must be exact previously prepared workspace')
                ds.remove(name);continue
            demand(not v.is_symlink() and name not in ('.git','.agents','.codex','userData','tmp','cache'),'non-source directory in candidate')
        for name in fs:
            v=directory/name
            demand(stat.S_ISREG(v.lstat().st_mode),'candidate contains non-regular file')
            files[v.relative_to(root).as_posix()]=sha(v)
    return files

demand(len(sys.argv)==3,'usage after explicit freeze: prepare-source.py <candidate-manifest> <sha256>')
m=pathlib.Path(sys.argv[1]);expected=sys.argv[2]
demand(m.parent==BASE and m.resolve()==m and m.is_file() and m.name.startswith('DEV100') and m.name.endswith('manifest.json'),'must use final coordinator DEV100 manifest')
demand(re.fullmatch('[a-f0-9]{64}',expected) is not None and sha(m)==expected,'coordinator manifest SHA mismatch')
demand(P.resolve()==P and C.resolve()==C and (C/'node_modules').resolve()==DEP,'exact private path/dependency identity')
demand(not (P/'source').exists() and not (P/'userData').exists() and not (P/'driver/source-input.json').exists(),'unique fresh root only')
j=json.loads(m.read_text());declared={}
for entry in j['overlay']+j.get('approvedAssets',[]):
    f=regular(C,entry['path']);digest=entry['sha256']
    demand(re.fullmatch('[a-f0-9]{64}',digest) is not None and sha(f)==digest,'candidate manifest input mismatch: '+entry['path'])
    demand(declared.get(entry['path'],digest)==digest,'manifest contradicts duplicate input')
    declared[entry['path']]=digest
demand(len(declared)>=300,'coordinator full frozen source/asset list required')
required=['src/main/core/bots/quality-service.ts','src/main/core/bots/result-service.ts','src/main/core/bots/context-runtime.ts','src/main/core/bots/attempt-service.ts','src/main/core/bots/work-control.ts','src/main/core/bots/native-document-work.ts','src/shared/bot-execution.ts']
# Keep the explicit list in the recorded tree; the coordinator manifest
# may include each changed path under its exact checked filename.
for f in required:
    demand(f in declared,'required changed production input missing from freeze manifest: '+f)
before=tree(C)
shutil.copytree(C,P/'source',symlinks=True)
after=tree(C);copied=tree(P/'source')
demand(before==after==copied and sha(m)==expected,'coordinator source changed during snapshot')
test=pathlib.Path('src/main/core/bots/a028-missing-output-supplement-private.test.ts')
demand(test.as_posix() not in copied,'private fixture filename already exists')
fixture=P/'driver/fixture.test.ts';shutil.copy2(fixture,P/'source'/test)
record={'scope':'fresh independent frozen candidate mirror; no copied business data; private fixture only','candidate':str(C),'manifestPath':str(m),'manifestSHA256':expected,'manifestCount':len(declared),'fullTreeCount':len(copied),'fullTreeFiles':copied,'fixture':test.as_posix(),'fixtureSHA256':sha(fixture),'dependencyRealpath':str(DEP),'frozenCandidateExecutionAuthorized':True}
out=P/'driver/source-input.json';out.write_text(json.dumps(record,indent=2,sort_keys=True)+'\n');out.chmod(0o600)
print(json.dumps({k:v for k,v in record.items() if k!='fullTreeFiles'},indent=2));print('sourceInputSHA256='+sha(out))
