#!/usr/bin/env python3
"""Only after coordinator explicitly authorizes the unique frozen candidate.
Snapshot production source files into this new test root; never copy business data.
"""
import hashlib,json,os,pathlib,re,shutil,stat,sys
P=pathlib.Path('/private/tmp/willyou-a065-codex-metering-prep-IL9C8DH8')
B=pathlib.Path('/private/tmp/willyou-bot-development.g3HVpS')
DEP=pathlib.Path('/Users/liubu/hx/4.uprxiao/SmartDD/node_modules')
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
def demand(q,m):
    if not q:raise SystemExit(m)

def regular(root,path):
    demand(isinstance(path,str),'relative manifest path required')
    rel=pathlib.PurePosixPath(path);demand(not rel.is_absolute() and '..' not in rel.parts and all(x not in ('.git','.agents','.codex','node_modules','userData') for x in rel.parts),'unsafe manifest path')
    f=root.joinpath(*rel.parts);demand(f.resolve()==f and f.is_file() and not f.is_symlink(),'manifest input not canonical regular file');return f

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
            v=directory/name;demand(stat.S_ISREG(v.lstat().st_mode),'candidate contains non-regular file');files[v.relative_to(root).as_posix()]=sha(v)
    return files

demand(len(sys.argv)==4,'usage after explicit freeze: prepare-source.py <candidate-source> <manifest> <manifest-sha256>')
C=pathlib.Path(sys.argv[1]);m=pathlib.Path(sys.argv[2]);expected=sys.argv[3]
demand(C.parent==B and C.resolve()==C and C.is_dir() and C.name.startswith('DEV') and 'source' in C.name and C.name!='DEV100-source','explicit next candidate source required')
demand(m.parent==B and m.resolve()==m and m.is_file() and m.name.startswith('DEV') and m.name.endswith('manifest.json'),'explicit final candidate manifest required')
demand(re.fullmatch('[a-f0-9]{64}',expected) is not None and sha(m)==expected,'coordinator manifest SHA mismatch')
demand(P.resolve()==P and (C/'node_modules').resolve()==DEP and not (P/'source').exists() and not (P/'userData').exists() and not (P/'driver/source-input.json').exists(),'fresh exact isolated root/dependency identity required')
j=json.loads(m.read_text());declared={}
for entry in j['overlay']+j.get('approvedAssets',[]):
    f=regular(C,entry['path']);d=entry['sha256'];demand(re.fullmatch('[a-f0-9]{64}',d) is not None and sha(f)==d,'candidate manifest input mismatch: '+entry['path']);demand(declared.get(entry['path'],d)==d,'manifest contradicts duplicate input');declared[entry['path']]=d
demand(len(declared)>=300,'coordinator full frozen source/asset list required')
for f in ['src/main/core/agent/agent-store.ts','src/main/core/agent/agent-run-service.ts','src/main/core/agent/driver.ts','src/main/core/bots/m14-budget-authority.ts','src/shared/bot-admission.ts']:
    demand(f in declared,'required metering seam not frozen: '+f)
before=tree(C);shutil.copytree(C,P/'source',symlinks=True);after=tree(C);copied=tree(P/'source');demand(before==after==copied and sha(m)==expected,'candidate source changed during snapshot')
fixture=P/'driver/fixture.test.ts';test=pathlib.Path('src/main/core/bots/a065-codex-metering-private.test.ts');demand(test.as_posix() not in copied,'private fixture filename unexpectedly exists');shutil.copy2(fixture,P/'source'/test)
record={'scope':'fresh frozen candidate copy, independent controlled synthetic metering fixtures; no original business data','candidate':str(C),'manifestPath':str(m),'manifestSHA256':expected,'manifestCount':len(declared),'fullTreeCount':len(copied),'fullTreeFiles':copied,'fixture':test.as_posix(),'fixtureSHA256':sha(fixture),'dependencyRealpath':str(DEP),'officialSchemaSHA256':'aba4f6c7e4a19b2b842c08ee793b57000c07dafd57b922ad0d8e7c76609108c2','frozenCandidateExecutionAuthorized':True}
out=P/'driver/source-input.json';out.write_text(json.dumps(record,indent=2,sort_keys=True)+'\n');out.chmod(0o600);print(json.dumps({k:v for k,v in record.items() if k!='fullTreeFiles'},indent=2));print('sourceInputSHA256='+sha(out))
