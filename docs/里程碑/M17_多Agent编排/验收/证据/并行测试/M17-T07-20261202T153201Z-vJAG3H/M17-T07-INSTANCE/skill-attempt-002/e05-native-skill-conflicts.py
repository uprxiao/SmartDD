#!/usr/bin/env python3
"""Actual offline native Skill collision/snapshot observations; no model, no account.
Candidate host preflight checks real local files and actual native directory responses.
"""
import argparse, importlib.util, hashlib, json, os, shutil, sys, tempfile
from pathlib import Path
sys.dont_write_bytecode=True
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
def skill(root,name,body):
    p=root/name/'SKILL.md';p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(f'---\nname: {name}\ndescription: Harmless fixture only\n---\n{body}\n');return p
def loadmod(p):
    sp=importlib.util.spec_from_file_location('m17_offline_probe',p);mod=importlib.util.module_from_spec(sp);sp.loader.exec_module(mod);return mod
def rows(r):
    return [s for d in r.get('result',{}).get('data',[]) for s in d.get('skills',[]) if s.get('name','').startswith('m17-')]
def frozen_ok(refs):
    by={}
    for r in refs:
        p=Path(r['path'])
        if not p.is_file() or sha(p)!=r['sha256']:return False,'missing-or-mutated-frozen-skill'
        by.setdefault(r['effective'],set()).add((str(p),r['sha256']))
    if any(len(v)>1 for v in by.values()):return False,'effective-skill-name-collision'
    return True,None
def ref(p,n):return {'path':str(p),'effective':n,'sha256':sha(p)}
a=argparse.ArgumentParser()
for n in ('root','out','input','base-probe','codex','claude','node','helper'):a.add_argument('--'+n,type=Path,required=True)
a=a.parse_args()
root=a.root.resolve(strict=True);out=a.out.resolve();assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and out!=root
out.mkdir(parents=True,exist_ok=True);assert not (out/'result.json').exists()
for l in (a.input/'SHA256.txt').read_text().splitlines():h,n=l.split();assert sha(a.input/n)==h
mod=loadmod(a.base_probe.resolve());helper=a.helper.resolve();assert helper.is_relative_to(root)
q=mod.Probe(out,helper);rt=Path(tempfile.mkdtemp(prefix='m17-conflict-',dir=root));project=rt/'project';project.mkdir()
error=None
try:
    # Scenario 1: same effective name from two private roots; native behavior is
    # recorded, never used as the sole conflict detector.
    fa=skill(rt/'a','m17-collision','Version A');fb=skill(rt/'b','m17-collision','Version B')
    env=mod.env_for(rt,'codex-conflict',a.node.resolve())
    with mod.Peer(q,'codex-conflict',a.codex.resolve(),['app-server','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false'],project,env) as p:
        i=p.rpc('initialize',dict(clientInfo=dict(name='m17-conflict-research',version='1'),capabilities=dict(experimentalApi=True)));p.rpc('initialized',{},True)
        mount=p.rpc('skills/extraRoots/set',dict(extraRoots=[str(fa.parent),str(fb.parent)]))
        vis=rows(p.rpc('skills/list',dict(cwds=[str(project)])))
        native=[s for s in vis if s.get('name')=='m17-collision'];ok,reason=frozen_ok([ref(fa,'m17-collision'),ref(fb,'m17-collision')])
        q.check('F01','result' in i and 'result' in mount and not ok and reason=='effective-skill-name-collision',dict(native=native,nativeVisibleCount=len(native),sourceHashes=[sha(fa),sha(fb)],candidate=reason),'native catalog plus candidate conflict guard; no thread/model')
    # Scenario 2: same effective name as mandatory project rule cannot be
    # silently overwritten by another private Step source.
    pr=skill(project/'.agents/skills','m17-required','Mandatory project rule');node=skill(rt/'step','m17-required','Conflicting node rule')
    env=mod.env_for(rt,'codex-mandatory',a.node.resolve())
    with mod.Peer(q,'codex-mandatory',a.codex.resolve(),['app-server','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false'],project,env) as p:
        p.rpc('initialize',dict(clientInfo=dict(name='m17-conflict-research',version='1'),capabilities=dict(experimentalApi=True)));p.rpc('initialized',{},True)
        mount=p.rpc('skills/extraRoots/set',dict(extraRoots=[str(node.parent)]));native=[s for s in rows(p.rpc('skills/list',dict(cwds=[str(project)]))) if s.get('name')=='m17-required']
        ok,reason=frozen_ok([ref(pr,'m17-required'),ref(node,'m17-required')])
        q.check('F02','result' in mount and not ok and reason=='effective-skill-name-collision',dict(native=native,mandatoryPath=str(pr),mandatoryHash=sha(pr),nodeHash=sha(node),candidate=reason),'candidate refuses collision; native directory not assumed to choose project requirement')
    # Scenario 3: original source changes after a true frozen copy. Native
    # discovery must point at frozen copy, not source path.
    orig=skill(rt/'source','m17-frozen','Version one');fr=rt/'private-frozen/m17-frozen/SKILL.md';fr.parent.mkdir(parents=True);shutil.copy2(orig,fr);frozen=ref(fr,'m17-frozen')
    orig.write_text(orig.read_text().replace('Version one','Version two'))
    env=mod.env_for(rt,'codex-version',a.node.resolve())
    with mod.Peer(q,'codex-version',a.codex.resolve(),['app-server','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false'],project,env) as p:
        p.rpc('initialize',dict(clientInfo=dict(name='m17-conflict-research',version='1'),capabilities=dict(experimentalApi=True)));p.rpc('initialized',{},True)
        mount=p.rpc('skills/extraRoots/set',dict(extraRoots=[str(fr.parent)]));native=[s for s in rows(p.rpc('skills/list',dict(cwds=[str(project)]))) if s.get('name')=='m17-frozen']
        ok,reason=frozen_ok([frozen]);exact=len(native)==1 and native[0].get('path')==str(fr)
        q.check('F03','result' in mount and ok and sha(orig)!=sha(fr) and exact,dict(sourceNewHash=sha(orig),frozenOriginalHash=frozen['sha256'],native=native),'native discovery bound to private snapshot; no actual model consumption')
        # Deliberate source mutation and missing-file cases; candidate verifies
        # disk digest even if native catalogue caches a now-invalid path.
        fr.write_text(fr.read_text()+'Changed private content.\n')
        observed=[s for s in rows(p.rpc('skills/list',dict(cwds=[str(project)]))) if s.get('name')=='m17-frozen']
        ok,reason=frozen_ok([frozen])
        q.check('F04',not ok and reason=='missing-or-mutated-frozen-skill',dict(nativeAfterMutation=observed,expectedHash=frozen['sha256'],actualHash=sha(fr),candidate=reason),'exact disk content guard independent of native metadata')
        fr.unlink()
        observed=[s for s in rows(p.rpc('skills/list',dict(cwds=[str(project)]))) if s.get('name')=='m17-frozen'];ok,reason=frozen_ok([frozen])
        q.check('F05',not ok and reason=='missing-or-mutated-frozen-skill',dict(nativeAfterRemoval=observed,fileExists=fr.exists(),candidate=reason),'no thread start after invalid frozen skill')
    def plugin(label,name,body):
        pl=rt/label;(pl/'.claude-plugin').mkdir(parents=True)
        (pl/'.claude-plugin/plugin.json').write_text(json.dumps(dict(name=name,version='1.0.0',description='Harmless fixture',author=dict(name='Research'))))
        f=skill(pl/'skills','m17-proof',body);return pl,f
    pa,pfa=plugin('claude-a','m17-same','A');pb,pfb=plugin('claude-b','m17-same','B')
    env=mod.env_for(rt,'claude-collision',a.node.resolve())
    c,raw=q.cli('claude-collision-list',a.claude.resolve(),['--plugin-dir',str(pa),'--plugin-dir',str(pb),'plugin','list','--json'],project,env)
    native=json.loads(raw) if c==0 else []
    vis=[x for x in native if x.get('id','').startswith('m17-same@')]
    ok,reason=frozen_ok([ref(pfa,'m17-same:m17-proof'),ref(pfb,'m17-same:m17-proof')])
    q.check('F06',not ok and reason=='effective-skill-name-collision',dict(nativeExit=c,nativePlugins=vis,sourceHashes=[sha(pfa),sha(pfb)],candidate=reason),'same plugin/effective skill identity conflict; no model')
    pc,pfc=plugin('claude-c','m17-one','C');pd,pfd=plugin('claude-d','m17-two','D')
    env=mod.env_for(rt,'claude-namespace',a.node.resolve())
    c,raw=q.cli('claude-namespace-list',a.claude.resolve(),['--plugin-dir',str(pc),'--plugin-dir',str(pd),'plugin','list','--json'],project,env)
    vals=[]
    for pl,name in ((pc,'m17-one'),(pd,'m17-two')):
        ec,rr=q.cli(name+'-validate',a.claude.resolve(),['plugin','validate','--json',str(pl)],project,env)
        vals.append({'exit':ec,'provides':json.loads(rr).get('provides',{}).get('skills',[])})
    native=[x for x in json.loads(raw) if x.get('id','').startswith(('m17-one@','m17-two@'))] if c==0 else []
    ok,reason=frozen_ok([ref(pfc,'m17-one:m17-proof'),ref(pfd,'m17-two:m17-proof')])
    q.check('F07',ok and c==0 and len(native)==2 and all(v['exit']==0 for v in vals) and {s for v in vals for s in v['provides']}=={'m17-one:m17-proof','m17-two:m17-proof'},dict(nativePlugins=native,provides=vals,candidate=ok),'actual namespaces disambiguate native Skill name; mandatory project precedence still a product policy')
except Exception as e:
    error=repr(e);q.check('UNEXPECTED',False,dict(error=error),'fixture issue; original outputs retained')
finally:
    all_groups=all(x.get('groupAfter',{}).get('state')=='stopped' for x in q.exits if 'groupAfter' in x)
    if all_groups:shutil.rmtree(rt)
    dump(out/'cleanup.json',dict(processes=q.exits,ownedRpcGroupsStopped=all_groups,privateRuntimeRemoved=not rt.exists()))
    dump(out/'result.json',dict(scope='actual offline native directory/manifest collision observations plus candidate disk-content guard',checks=q.checks,error=error,baseProbeSHA256=sha(a.base_probe),limitations=['No actual model Skill execution or OS tool policy; native listing can obscure conflicts, candidate checks source files before start.', 'No selected official template/license approval inferred.']))
    dump(out/'manifest.json',dict(files=[dict(path=str(p.relative_to(out)),bytes=p.stat().st_size,sha256=sha(p)) for p in sorted(out.rglob('*')) if p.is_file() and p.name!='manifest.json']))
raise SystemExit(0 if len(q.checks)==7 and all(x['status']=='passed' for x in q.checks) and all_groups else 1)
