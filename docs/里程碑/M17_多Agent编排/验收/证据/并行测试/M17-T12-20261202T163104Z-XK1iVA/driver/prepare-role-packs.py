#!/usr/bin/env python3
"""Reconstruct two R9 trusted plain role trees from exact LOCAL pinned Git blobs.
No Skill instruction/procedure is executed. Only metadata is later read by native.
"""
from pathlib import Path
import sys,hashlib,json,subprocess
b=Path(sys.argv[1]).resolve(strict=True)
a=Path(sys.argv[2]).resolve()
assert a.is_relative_to(b) and a!=b
expected=json.loads((b/'r9-candidate-bindings.json').read_text())
audit=json.loads((b/'r9-source-audit.json').read_text())
sha=lambda raw:hashlib.sha256(raw).hexdigest()
stable=lambda x:sha(json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode())
def tree(p):
 entries=sorted(p.rglob('*'));assert all(not x.is_symlink() and (x.is_file() or x.is_dir()) for x in entries)
 return {x.relative_to(p).as_posix():sha(x.read_bytes()) for x in entries if x.is_file()}
receipt={}
manifest=json.loads((b/'r9-native-manifest.json').read_text())
expected_binding_sha=next(x['sha256'] for x in manifest['files'] if x['path']=='attempt-002/candidate-bindings.json')
assert sha((b/'r9-candidate-bindings.json').read_bytes())==expected_binding_sha
root=Path(audit['sources']['matt']['sourceRoot']).resolve(strict=True)
assert root==Path('/Users/liubu/hx/3.GitHubProject/mattpocock-skills').resolve(strict=True)
for role in ['planning','worker']:
 r=expected['roles'][role];assert stable(r['binding'])==r['bindingSHA']
 roles=[]
 for e in r['binding']['skills']:
  name=e['stableSource'].split(':',1)[1] if not e['stableSource'].startswith('fixture:') else 'm17-project-rule'
  dest=a/'runtime'/'roles'/role/name;dest.mkdir(parents=True)
  if e['stableSource']=='fixture:project-rule':
   (dest/'SKILL.md').write_text('---\nname: m17-project-rule\ndescription: Harmless research fixture only\n---\nRespect the frozen project requirement in this harmless fixture.\n')
   assert tree(dest)==e['files'] and stable(tree(dest))==e['treeSHA']
  else:
   selected=audit['selected'][name];assert selected['source']=='matt'
   package=selected['rootRelativePackage']; rev=e['revision']
   assert not Path(package).is_absolute() and '..' not in Path(package).parts
   lines=subprocess.check_output(['git','-C',str(root),'ls-tree','-r',rev,'--',package],text=True).splitlines()
   paths=[]
   for line in lines:
    meta,path=line.split('\t',1); mode,kind,_=meta.split();assert mode in ['100644','100755'] and kind=='blob'
    rel=Path(path).relative_to(package).as_posix();paths.append(rel)
   assert set(paths)==set(e['files'])
   for f,h in e['files'].items():
    data=subprocess.check_output(['git','-C',str(root),'show',rev+':'+package+'/'+f]);assert sha(data)==h,(name,f)
    p=dest/f;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(data);p.chmod(0o600)
   assert tree(dest)==e['files'] and stable(tree(dest))==e['treeSHA']
   license_bytes=subprocess.check_output(['git','-C',str(root),'show',rev+':LICENSE'])
   assert sha(license_bytes)==e['licenseSHA']
  roles.append({'name':name,'path':str(dest),'files':e['files'],'treeSHA':e['treeSHA'],'source':e['stableSource'],'revision':e['revision']})
 receipt[role]={'bindingSHA':r['bindingSHA'],'binding':r['binding'],'roots':roles}
project=a/'runtime'/'project'
extra=project/'.agents'/'skills'/'m17-unrelated-local';extra.mkdir(parents=True)
(extra/'SKILL.md').write_text('---\nname: m17-unrelated-local\ndescription: Harmless research fixture only\n---\nUnrelated native fixture remains discoverable.\n')
for p in ['home','codex','tmp','xdg','cache']:
 (a/'runtime'/p).mkdir(parents=True,exist_ok=True)
(a/'runtime'/'codex'/'config.toml').write_text('analytics.enabled = false\n')
(a/'pack-receipt.json').write_text(json.dumps({'source':'actual R9 pinned local Git blobs and exact recreated fixture', 'bindingArchiveSHA':expected_binding_sha,'roles':receipt,'unrelated':{'name':'m17-unrelated-local','path':str(extra/'SKILL.md'),'sha256':sha((extra/'SKILL.md').read_bytes())}},indent=2,ensure_ascii=False)+'\n')
print('Actual R9 planning/worker packs restored with all file/tree/binding SHA verified.')
