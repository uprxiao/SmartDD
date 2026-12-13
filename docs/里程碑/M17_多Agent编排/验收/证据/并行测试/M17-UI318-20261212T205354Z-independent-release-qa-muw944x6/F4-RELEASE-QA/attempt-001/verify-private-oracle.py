from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory
import json, os, shutil, subprocess

root=Path('/private/tmp/willyou-independent-release-qa.muw944x6')
assert root.resolve()==root
fixture=root/'a045-f4-project-preflight'
names=['counter.mjs','author-check.mjs','qa-final.mjs','spec.md']
identity=lambda p:sha256(p.read_bytes()).hexdigest()
before={name:identity(fixture/name) for name in names}
source='''import {readFileSync,writeFileSync} from 'node:fs';
export function readCounter(path) {
  let text;
  try { text=readFileSync(path,'utf8'); }
  catch(error) { if(error.code==='ENOENT')return 0; throw error; }
  if(!/^\\d+\\n$/.test(text)) throw Object.assign(new Error('invalid counter'),{code:'INVALID_COUNTER'});
  return Number(text);
}
export function incrementCounter(path) {
  const next=readCounter(path)+1;
  writeFileSync(path,next+'\\n');
  return next;
}
'''
env={'PATH':'/opt/homebrew/bin:/usr/bin:/bin','HOME':str(root/'fixture-home'),'TMPDIR':str(root/'fixture-tmp'),'LC_ALL':'C'}
def run(entry,args,cwd):
    return subprocess.run(['/opt/homebrew/bin/node',str(entry),*args],cwd=cwd,env=env,
                          capture_output=True,text=True,timeout=4,check=False)
records=[]
with TemporaryDirectory(prefix='fixture-control-',dir=root/'fixture-tmp') as tmp:
    control=Path(tmp)
    candidate=control/'ordinary-control'
    scratch=control/'scratch-work'
    candidate.mkdir(mode=0o700)
    scratch.mkdir(mode=0o700)
    for case in ('AC1','AC2'):
        denied=run(fixture/'qa-final.mjs',[case],scratch)
        assert denied.returncode!=0 and not denied.stdout and 'counter feature pending' in denied.stderr
        assert not list(scratch.iterdir())
        records.append({'kind':'controlled ordinary Node original Git red bytes','case':case,'exit':denied.returncode,'cleanScratch':True,
                        'stdoutBytes':len(denied.stdout.encode()),'stderrSha256':sha256(denied.stderr.encode()).hexdigest()})
    for name in ['author-check.mjs','qa-final.mjs']:
        shutil.copyfile(fixture/name,candidate/name)
        assert identity(candidate/name)==before[name]
    (candidate/'counter.mjs').write_text(source)
    for entry,case,stdout in [('author-check.mjs',None,'author-local-pass\n'),('qa-final.mjs','AC1','AC1-verified-and-clean\n'),('qa-final.mjs','AC2','AC2-verified-and-clean\n')]:
        positive=run(candidate/entry,[case] if case else [],scratch)
        assert positive.returncode==0 and positive.stdout==stdout and positive.stderr==''
        assert not list(scratch.iterdir())
        records.append({'kind':'controlled ordinary Node test oracle positive control','entry':entry,'case':case,
                        'exit':positive.returncode,'cleanScratch':True,'stdoutSha256':sha256(stdout.encode()).hexdigest()})
    assert {name:identity(fixture/name) for name in names}==before
assert not control.exists()
print(json.dumps({'records':records,'fixtureOriginalHashes':before,'testOnlyRun':True,'bundledNativeVerificationRun':False,
                  'formalAuthorOrQAExecuted':False,'temporaryControlRemoved':True},indent=2))
