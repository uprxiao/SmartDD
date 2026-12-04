#!/usr/bin/env python3
"""Test one research-only candidate role pack's real native directory/validator compatibility.
Never executes instructions, model, network, or copies into user/project Skills.
"""
import argparse, hashlib, importlib.util, json, re, shutil, sys, tempfile
from pathlib import Path
sys.dont_write_bytecode=True
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,v):p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
a=argparse.ArgumentParser()
for n in ('root','out','source-audit','base-probe','codex','claude','node','helper'):a.add_argument('--'+n,type=Path,required=True)
a=a.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve();assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and out!=root
out.mkdir(parents=True,exist_ok=True);assert not(out/'result.json').exists()
audit=json.loads(a.source_audit.read_text());spec=importlib.util.spec_from_file_location('m17_offline',a.base_probe);mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
helper=a.helper.resolve();assert helper.is_relative_to(root)
q=mod.Probe(out,helper);rt=Path(tempfile.mkdtemp(prefix='m17-pack-',dir=root));project=rt/'project';project.mkdir()
pack=rt/'private-pack';(pack/'.claude-plugin').mkdir(parents=True);(pack/'skills').mkdir()
(pack/'.claude-plugin/plugin.json').write_text(json.dumps(dict(name='m17-role-research',version='0.0.0',description='Local research candidate pack',author=dict(name='Research'))))
selection=[('matt','grill-with-docs'),('matt','research'),('matt','codebase-design'),('matt','to-spec'),('matt','to-tickets'),('matt','implement'),('pstack','create-verification-skill'),('matt','code-review'),('matt','retro')]
records=[];error=None
try:
    for src,name in selection:
        e=next(x for x in audit['entries'] if x['source']==src and x['candidate']==name and x.get('sha256'))
        srcroot=Path(audit['sources'][src]['root']);original=srcroot/e['path']
        assert sha(original)==e['sha256'] and original.name=='SKILL.md'
        d=pack/'skills'/name
        files=[x for x in original.parent.rglob('*') if x.is_file()]
        assert not any(x.is_symlink() for x in original.parent.rglob('*'))
        shutil.copytree(original.parent,d)
        hashes={str(x.relative_to(original.parent)):sha(x) for x in files}
        assert hashes=={str(x.relative_to(d)):sha(x) for x in d.rglob('*') if x.is_file()}
        links=[]
        for l in re.findall(r'\[[^\]]*\]\(([^)]+)\)',original.read_text()):
            l=l.split('#')[0]
            if l and not re.match(r'\w+://',l) and not l.startswith('/'):
                p=(d/l).resolve()
                links.append(dict(relative=l,existsInFrozenCopy=p.is_relative_to(d.resolve()) and p.exists()))
        records.append(dict(source=src,name=name,original=str(original),frozenSkill=str(d/'SKILL.md'),fileHashes=hashes,relativeMarkdownLinks=links,license=next(x for x in e['licenseEvidence'] if Path(x['path']).name=='LICENSE' and x['textKind']=='MIT text')))
    q.check('K01',len(records)==9 and all(all(x['existsInFrozenCopy'] for x in r['relativeMarkdownLinks']) for r in records),dict(records=records),'copy/hash + markdown relative link check; not exhaustive dynamic dependency closure')
    env=mod.env_for(rt,'codex-pack',a.node.resolve())
    with mod.Peer(q,'codex-pack',a.codex.resolve(),['app-server','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false'],project,env) as peer:
        i=peer.rpc('initialize',dict(clientInfo=dict(name='m17-pack-audit',version='1'),capabilities=dict(experimentalApi=True)));peer.rpc('initialized',{},True)
        mount=peer.rpc('skills/extraRoots/set',dict(extraRoots=[str(Path(r['frozenSkill']).parent) for r in records]))
        result=peer.rpc('skills/list',dict(cwds=[str(project)]));rows=[x for d in result.get('result',{}).get('data',[]) for x in d.get('skills',[])]
        # Native Codex 0.171.0 recognizes a plugin ancestor even via extraRoots.
        # Keep the exact namespace rather than treating all runtime names as base names.
        actual=[x for x in rows if x.get('path') in {r['frozenSkill'] for r in records} and x.get('enabled',True)]
        exact=all(sum(x.get('name')=='m17-role-research:'+r['name'] and x.get('path')==r['frozenSkill'] for x in actual)==1 for r in records)
        q.check('K02a','result' in i and 'result' in mount and exact,dict(nativeNamespaced=exact,selected=[dict(name=x.get('name'),path=x.get('path'),scope=x.get('scope')) for x in actual]),'actual Codex catalog imports plugin namespace; base-name assumption is false')
    # Separate plugin-free actual frozen layout for the existing Codex exact-name contract.
    plain=rt/'codex-plain';plain.mkdir()
    for r in records:
        src=Path(r['frozenSkill']).parent;d=plain/r['name'];shutil.copytree(src,d);r['plainFrozenSkill']=str(d/'SKILL.md')
        assert {str(x.relative_to(d)):sha(x) for x in d.rglob('*') if x.is_file()}==r['fileHashes']
    env=mod.env_for(rt,'codex-plain-home',a.node.resolve())
    with mod.Peer(q,'codex-plain',a.codex.resolve(),['app-server','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false'],project,env) as peer:
        i=peer.rpc('initialize',dict(clientInfo=dict(name='m17-pack-audit',version='1'),capabilities=dict(experimentalApi=True)));peer.rpc('initialized',{},True)
        mount=peer.rpc('skills/extraRoots/set',dict(extraRoots=[str(Path(r['plainFrozenSkill']).parent) for r in records]))
        result=peer.rpc('skills/list',dict(cwds=[str(project)]));rows=[x for d in result.get('result',{}).get('data',[]) for x in d.get('skills',[])]
        actual=[x for x in rows if x.get('name') in {r['name'] for r in records} and x.get('enabled',True)]
        exact=all(sum(x.get('name')==r['name'] and x.get('path')==r['plainFrozenSkill'] for x in actual)==1 and sum(x.get('name')==r['name'] for x in actual)==1 for r in records)
        q.check('K02b','result' in i and 'result' in mount and exact,dict(nativeExact=exact,selected=[dict(name=x.get('name'),path=x.get('path'),scope=x.get('scope')) for x in actual]),'exact same content in plugin-free Codex layout; native catalog only, no model')
    env=mod.env_for(rt,'claude-pack',a.node.resolve())
    code,raw=q.cli('claude-pack-validate',a.claude.resolve(),['plugin','validate','--json',str(pack)],project,env)
    v=json.loads(raw);provides=v.get('provides',{}).get('skills',[])
    q.check('K03',code==0 and v.get('success') is True and set(provides)=={'m17-role-research:'+r['name'] for r in records},dict(exit=code,success=v.get('success'),provides=provides),'actual native manifest/metadata compatibility, not invocation')
    code,raw=q.cli('claude-pack-list',a.claude.resolve(),['--plugin-dir',str(pack),'plugin','list','--json'],project,env)
    items=[x for x in json.loads(raw) if x.get('id')=='m17-role-research@inline'] if code==0 else []
    q.check('K04',code==0 and len(items)==1 and items[0].get('scope')=='session' and items[0].get('installPath')==str(pack) and all(sha(Path(r['original']))==r['fileHashes']['SKILL.md'] for r in records),dict(sessionPlugin=items,sourceUnchanged=True),'actual private inline registration; no user config or install')
except Exception as e:error=repr(e);q.check('UNEXPECTED',False,dict(error=error),'fixture failure; preserve raw results')
finally:
    stopped=all(x.get('groupAfter',{}).get('state')=='stopped' for x in q.exits if 'groupAfter' in x)
    if stopped:shutil.rmtree(rt)
    dump(out/'cleanup.json',dict(processes=q.exits,runtimeRemoved=not rt.exists()))
    dump(out/'result.json',dict(scope='one proposed nine-Skill research pack only; no final selection or distribution; native catalog/validator evidence',selection=selection,sourceAuditSHA256=sha(a.source_audit),checks=q.checks,error=error,limitations=['Root license/source hash evidence only; final license notices and complete selected dependency/runtime permissions need review.', 'No execution of third-party Skill code/instructions/model, not a final official template.']))
    dump(out/'manifest.json',dict(files=[dict(path=str(p.relative_to(out)),bytes=p.stat().st_size,sha256=sha(p)) for p in sorted(out.rglob('*')) if p.is_file() and p.name!='manifest.json']))
raise SystemExit(0 if len(q.checks)==5 and all(x['status']=='passed' for x in q.checks) and not error and stopped else 1)
