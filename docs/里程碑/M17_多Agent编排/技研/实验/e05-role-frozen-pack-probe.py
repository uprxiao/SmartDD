#!/usr/bin/env python3
"""Pre-development research: native discovery of four per-role frozen packs.

Only the nine previously audited local engineering Skill directories and a
harmless synthetic mandatory project rule are copied into a new private root.
No instructions, scripts, native model turns, account, or network are executed.
"""
import argparse, hashlib, importlib.util, json, re, shutil, subprocess, sys, tempfile
from pathlib import Path
sys.dont_write_bytecode=True

def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def stable(x): return hashlib.sha256(json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()
def dump(p,v): p.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def tree(p):
    assert p.is_dir() and not p.is_symlink()
    paths=sorted(p.rglob('*'))
    assert all(not x.is_symlink() and (x.is_file() or x.is_dir()) for x in paths)
    files=[x for x in paths if x.is_file()]
    assert len(files)<=100 and sum(x.stat().st_size for x in files)<=2*1024*1024
    return {x.relative_to(p).as_posix():sha(x) for x in files}
def loadmod(p):
    sp=importlib.util.spec_from_file_location('m17_r9_base',p);mod=importlib.util.module_from_spec(sp);sp.loader.exec_module(mod);return mod
def visible(result):
    assert 'result' in result,result
    return [s for d in result['result'].get('data',[]) for s in d.get('skills',[])]
def native_rows(result,names):
    return [dict(name=s.get('name'),path=s.get('path'),scope=s.get('scope'),enabled=s.get('enabled',True)) for s in result if s.get('name') in names]
def fresh_fixture(root,name,text):
    p=root/name/'SKILL.md';p.parent.mkdir(parents=True,exist_ok=True)
    p.write_text(f'---\nname: {name}\ndescription: Harmless research fixture only\n---\n{text}\n')
    return p
def exact(result,refs):
    # A native catalogue is detection metadata, not content proof or execution.
    return all(sum(x.get('name')==name and x.get('enabled',True) for x in result)==1 and
               sum(x.get('name')==name and x.get('path')==str(path) and x.get('enabled',True) for x in result)==1 for name,path in refs.items())
ROLE={
'planning':['grill-with-docs','research','codebase-design','to-spec','to-tickets'],
'worker':['implement'],
'verification':['create-verification-skill','code-review'],
'closure':['retro']}
MANDATORY='m17-project-rule'
UNRELATED='m17-unrelated-local'
SELECTION={n:('pstack' if n=='create-verification-skill' else 'matt') for names in ROLE.values() for n in names}
a=argparse.ArgumentParser()
for name in ('root','out','input','source-audit','base-probe','codex','claude','node','helper'):a.add_argument('--'+name,type=Path,required=True)
a=a.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve()
assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and out!=root and not out.exists()
out.mkdir()
for line in (a.input/'SHA256.txt').read_text().splitlines():h,n=line.split();assert sha(a.input/n)==h
audit=json.loads(a.source_audit.read_text());mod=loadmod(a.base_probe.resolve());helper=a.helper.resolve(strict=True);assert helper.is_relative_to(root)
q=mod.Probe(out,helper);rt=Path(tempfile.mkdtemp(prefix='m17-role-freeze-',dir=root))
pack_records={};sources={};originals={};licenses={};error=None
cli_config=['app-server','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','analytics.enabled=false']
try:
    # Full package contents and exact pinned Git blobs (Matt). PStack remains
    # a local installed mirror with declared provenance only.
    for name,source in SELECTION.items():
        e=next(x for x in audit['entries'] if x['source']==source and x['candidate']==name and x.get('sha256'))
        srcroot=Path(audit['sources'][source]['root']).resolve(strict=True);orig=(srcroot/e['path']).resolve(strict=True)
        assert orig.is_relative_to(srcroot) and orig.name=='SKILL.md' and sha(orig)==e['sha256']
        hs=tree(orig.parent);rev=audit['sources'][source].get('commit') or audit['sources'][source].get('declaredCommit')
        if source=='matt':
            for rel,h in hs.items():
                file=str((orig.parent/rel).relative_to(srcroot))
                p=subprocess.run(['git','-C',str(srcroot),'show',rev+':'+file],check=True,capture_output=True,timeout=15)
                assert hashlib.sha256(p.stdout).hexdigest()==h,(name,rel)
        else:
            assert sha(srcroot/'CODEX_INSTALLATION.json')==audit['sources'][source]['installationMetadataSHA']
        license_file=Path(audit['sources'][source]['rootLicense']['path']).resolve(strict=True)
        assert license_file.is_relative_to(srcroot) and sha(license_file)==audit['sources'][source]['rootLicense']['sha256']
        licenses[source]={'sha256':sha(license_file),'kind':audit['sources'][source]['rootLicense']['textKind']}
        originals[name]=orig.parent
        sources[name]={'stableSource':source+':'+name,'revision':rev,'provenance':'pinned-local-git-blobs' if source=='matt' else 'declared-local-mirror-revision',
                       'files':hs,'treeSHA':stable(hs),'licenseSHA':licenses[source]['sha256']}
    fixture=fresh_fixture(rt/'original-project',MANDATORY,'Respect the frozen project requirement in this harmless fixture.')
    mandatory={'stableSource':'fixture:project-rule','revision':'fixture-1','files':tree(fixture.parent),'treeSHA':stable(tree(fixture.parent))}
    project=rt/'run-worktree';project.mkdir();extra=fresh_fixture(project/'.agents/skills',UNRELATED,'Unrelated native fixture remains discoverable.')
    for role,names in ROLE.items():
        frozen=rt/'frozen'/role;plain=frozen/'codex';plugin=frozen/'claude';plain.mkdir(parents=True);(plugin/'.claude-plugin').mkdir(parents=True);(plugin/'skills').mkdir()
        namespace='m17-role-'+role
        dump(plugin/'.claude-plugin/plugin.json',dict(name=namespace,version='0.0.0',description='Local research role candidate, not approved',author=dict(name='Research')))
        refs={}
        for name in names+[MANDATORY]:
            src=fixture.parent if name==MANDATORY else originals[name]
            expected=mandatory['files'] if name==MANDATORY else sources[name]['files']
            for dst in (plain/name,plugin/'skills'/name):
                shutil.copytree(src,dst);assert tree(dst)==expected
            refs[name]=str(plain/name/'SKILL.md')
        notice=frozen/'license-evidence';notice.mkdir()
        for source in sorted({SELECTION[n] for n in names}):
            p=Path(audit['sources'][source]['rootLicense']['path'])
            shutil.copyfile(p,notice/(source+'-LICENSE'));assert sha(notice/(source+'-LICENSE'))==licenses[source]['sha256']
        binding={'role':role,'templateRevision':'research-r9','skills':[sources[n] for n in names]+[mandatory]}
        raw=json.dumps(binding,ensure_ascii=False)
        assert str(root) not in raw and '/Users/' not in raw
        pack_records[role]={'binding':binding,'bindingSHA':stable(binding),'codexReferences':refs,'claudeNamespace':namespace,'claudePackage':str(plugin)}
    dump(out/'candidate-bindings.json',{'status':'research-only, not final official template','roles':{k:{'binding':v['binding'],'bindingSHA':v['bindingSHA']} for k,v in pack_records.items()}})
    q.check('R01',len(sources)==9 and len(pack_records)==4,{'roles':{k:v['bindingSHA'] for k,v in pack_records.items()},'sources':sources,'licenseEvidence':licenses},
            'Full file SHA (including supporting files) and portable role templates; local provenance/notice evidence not legal clearance.')
    # Actual separate native app-server sessions and exact role-specific lists.
    all_names=set(SELECTION)|{MANDATORY,UNRELATED};seen_ids=[]
    for role,names in ROLE.items():
        refs={k:Path(v) for k,v in pack_records[role]['codexReferences'].items()}
        env=mod.env_for(rt,'codex-home-'+role,a.node.resolve())
        with mod.Peer(q,'codex-role-'+role,a.codex.resolve(),cli_config,project,env) as p:
            init=p.rpc('initialize',dict(clientInfo=dict(name='m17-role-research',version='1'),capabilities=dict(experimentalApi=True)));p.rpc('initialized',{},True)
            mount=p.rpc('skills/extraRoots/set',dict(extraRoots=[str(x.parent) for x in refs.values()]))
            before=visible(p.rpc('skills/list',dict(cwds=[str(project)])))
            tr=p.rpc('thread/start',dict(cwd=str(project),approvalPolicy='never',sandbox='read-only',approvalsReviewer='user')).get('result',{})
            tid=tr.get('thread',{}).get('id')
            rd=p.rpc('thread/read',dict(threadId=tid,includeTurns=False)).get('result',{}) if tid else {}
            after=visible(p.rpc('skills/list',dict(cwds=[str(project)])))
            extras={x.get('name') for x in after if x.get('enabled',True)}.intersection(SELECTION)-set(names)
            row=native_rows(after,all_names)
            ok='result' in init and 'result' in mount and bool(tid) and rd.get('thread',{}).get('id')==tid and tr.get('sandbox',{}).get('type')=='readOnly' and tr.get('approvalPolicy')=='never' and not tr.get('thread',{}).get('turns') and exact(before,refs) and exact(after,refs) and not extras and exact(after,{UNRELATED:extra})
            q.check('R02-'+role,ok,dict(role=role,threadId=tid,emptyTurns=tr.get('thread',{}).get('turns'),nativeRows=row,otherRoleCandidates=sorted(extras),readOnly=tr.get('sandbox'),bindingSHA=pack_records[role]['bindingSHA']),
                    'Actual isolated native Codex session metadata; no model turn. Unrelated native project skill remains visible (non-exclusive).')
            if tid:seen_ids.append(tid)
    q.check('R03',len(seen_ids)==len(ROLE) and len(set(seen_ids))==len(ROLE),{'sessionIds':seen_ids},'Separate native thread identities, not model identity.')
    for role,names in ROLE.items():
        n=pack_records[role]['claudeNamespace'];plugin=Path(pack_records[role]['claudePackage']);env=mod.env_for(rt,'claude-home-'+role,a.node.resolve())
        ec,raw=q.cli('claude-role-'+role+'-validate',a.claude.resolve(),['plugin','validate','--json',str(plugin)],project,env);valid=json.loads(raw)
        expected={n+':'+name for name in names+[MANDATORY]}
        lc,lr=q.cli('claude-role-'+role+'-list',a.claude.resolve(),['--plugin-dir',str(plugin),'plugin','list','--json'],project,env);items=json.loads(lr)
        selected=[x for x in items if x.get('id','').startswith('m17-role-')]
        ok=ec==0 and lc==0 and valid.get('success') is True and set(valid.get('provides',{}).get('skills',[]))==expected and len(selected)==1 and selected[0].get('id')==n+'@inline' and selected[0].get('installPath')==str(plugin) and selected[0].get('scope')=='session'
        q.check('R04-'+role,ok,dict(exit=ec,listExit=lc,provides=valid.get('provides',{}).get('skills',[]),plugin=selected,bindingSHA=pack_records[role]['bindingSHA']),
                'Actual private plugin validator and session plugin registration; not a model consuming Skills, not exclusive native scope.')
    # Real native discovery may survive support-file changes. Compare the full
    # frozen content, not merely SKILL.md or native name/path. Mutate only the
    # invocation's private research copy, never the referenced source.
    rec=pack_records['planning'];base=Path(rec['codexReferences']['codebase-design']).parent;support=base/'DEEPENING.md';original_tree=sources['codebase-design']['files'];assert 'DEEPENING.md' in original_tree
    env=mod.env_for(rt,'codex-support-change',a.node.resolve())
    with mod.Peer(q,'codex-support-change',a.codex.resolve(),cli_config,project,env) as p:
        p.rpc('initialize',dict(clientInfo=dict(name='m17-role-research',version='1'),capabilities=dict(experimentalApi=True)));p.rpc('initialized',{},True)
        p.rpc('skills/extraRoots/set',dict(extraRoots=[str(base)]))
        before=visible(p.rpc('skills/list',dict(cwds=[str(project)])))
        support.write_bytes(support.read_bytes()+b'\nHarmless private fixture annotation.\n')
        observed=visible(p.rpc('skills/list',dict(cwds=[str(project)])))
        mutated=tree(base);same_main=mutated.get('SKILL.md')==original_tree.get('SKILL.md')
        q.check('R05',same_main and mutated!=original_tree and exact(before,{'codebase-design':base/'SKILL.md'}) and exact(observed,{'codebase-design':base/'SKILL.md'}),
                dict(mainHashUnchanged=same_main,expectedTree=stable(original_tree),actualTree=stable(mutated),nativeBefore=native_rows(before,{'codebase-design'}),nativeAfter=native_rows(observed,{'codebase-design'}),candidate='reject-full-tree-digest-mismatch'),
                'Native catalogue can still show identical SKILL.md and metadata despite supporting file change. Candidate host must verify full frozen tree.')
        support.unlink();missing=tree(base)
        q.check('R06',missing!=original_tree and 'DEEPENING.md' not in missing and missing.get('SKILL.md')==original_tree['SKILL.md'],dict(actualTree=stable(missing),originalTree=stable(original_tree),candidate='reject-missing-support-file'), 'Do not start a model for incomplete package.')
    # Same source referenced twice from different layers may deduplicate; two
    # different content hashes with the effective required name may not.
    pr=Path(pack_records['worker']['codexReferences'][MANDATORY]);different=fresh_fixture(rt/'private-conflict',MANDATORY,'Distinct harmless conflicting fixture.')
    same=[(MANDATORY,stable(tree(pr.parent))),(MANDATORY,stable(tree(pr.parent)))]
    collision=same+[(MANDATORY,stable(tree(different.parent)))]
    env=mod.env_for(rt,'codex-required-conflict',a.node.resolve())
    with mod.Peer(q,'codex-required-conflict',a.codex.resolve(),cli_config,project,env) as p:
        p.rpc('initialize',dict(clientInfo=dict(name='m17-role-research',version='1'),capabilities=dict(experimentalApi=True)));p.rpc('initialized',{},True)
        m=p.rpc('skills/extraRoots/set',dict(extraRoots=[str(pr.parent),str(different.parent)]));obs=visible(p.rpc('skills/list',dict(cwds=[str(project)])))
        q.check('R07','result' in m and len(set(same))==1 and len(set(collision))==2,dict(sameIdentityDedupCount=len(set(same)),conflictingIdentityCount=len(set(collision)),nativeRows=native_rows(obs,{MANDATORY}),candidate='reject-conflicting-effective-mandatory-name'),
                'Exact duplicate source/revision digest deduplicated; distinct project/name source not silently overridden, regardless of native listing. No native turn.')
    sources_unchanged=all(tree(originals[n])==sources[n]['files'] for n in sources)
    q.check('R08',sources_unchanged and tree(fixture.parent)==mandatory['files'],dict(sourceTreesUnchanged=sources_unchanged,mandatorySourceUnchanged=tree(fixture.parent)==mandatory['files']),
            'Actual original candidate source files unchanged; all mutations isolated.')
except Exception as e:
    error=repr(e);q.check('UNEXPECTED',False,dict(error=error),'preserve failing research probe')
finally:
    stopped=all(x.get('groupAfter',{}).get('state')=='stopped' for x in q.exits if 'groupAfter' in x)
    if stopped:shutil.rmtree(rt)
    dump(out/'cleanup.json',dict(processes=q.exits,privateRuntimeRemoved=not rt.exists(),ownedPeerGroupsStopped=stopped))
    shutil.copyfile(Path(__file__),out/Path(__file__).name);shutil.copyfile(a.base_probe,out/a.base_probe.name)
    dump(out/'result.json',dict(scope='research-only actual native metadata for nine previously inventoried local engineering candidate Skills in four role-specific packs; no instructions or model turns',checks=q.checks,error=error,sourceAuditSHA=sha(a.source_audit),modelCalls=0,formalPassed=0,
          limitations=['No upstream fetch or license/legal determination; PStack installed mirror revision declared only.','Actual Codex empty threads and Claude private plugin validation/list are not actual model Skill consumption or production role isolation.','Synthetic mandatory project rule, candidate digest/precedence guard and role mapping only; final source adaptation, dependencies and approval unresolved.']))
    dump(out/'manifest.json',dict(files=[dict(path=x.relative_to(out).as_posix(),bytes=x.stat().st_size,sha256=sha(x)) for x in sorted(out.rglob('*')) if x.is_file() and x.name!='manifest.json']))
raise SystemExit(0 if len(q.checks)==14 and all(x['status']=='passed' for x in q.checks) and not error and stopped else 1)
