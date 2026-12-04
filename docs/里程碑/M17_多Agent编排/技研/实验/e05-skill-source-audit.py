#!/usr/bin/env python3
"""Read-only provenance inventory of M17 candidate Skills already named by F39.
No copying of skill text, model execution, remote fetch, install, or legal conclusion.
"""
import argparse, hashlib, json, re, subprocess
from pathlib import Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
def git(repo,args):
    r=subprocess.run(['git','-C',str(repo),*args],capture_output=True,timeout=15)
    return r.stdout if r.returncode==0 else None
def license_info(p):
    if not p.is_file():return None
    text=p.read_text(errors='replace')
    kind='MIT text' if 'MIT License' in text[:200] else 'unclassified'
    return {'path':str(p),'sha256':sha(p),'textKind':kind}
def nearest_licenses(f,root):
    o=[]
    for p in [f.parent,*f.parent.parents]:
        if p==root.parent:break
        if not p.is_relative_to(root):break
        for n in ('LICENSE','LICENSE.md','LICENSE.txt','NOTICE','NOTICE.txt','NOTICE.md','COPYING'):
            x=license_info(p/n)
            if x:o.append(x)
        if p==root:break
    return o
def named_files(root,kind):
    if kind=='orca':
        out={p.stem:p for p in (root/'src/main/bots/bot-template-skills').glob('*.ts')}
        for p in (root/'skills').glob('*/SKILL.md'):out[p.parent.name]=p
        return out
    files=(root/'skills').glob('**/SKILL.md')
    out={}
    for p in files:out.setdefault(p.parent.name,[]).append(p)
    return out
a=argparse.ArgumentParser()
for x in ('out','matt','pstack','orca','codex-skills','agent-skills'):a.add_argument('--'+x,type=Path,required=True)
a=a.parse_args();o=a.out.resolve();o.mkdir(parents=True,exist_ok=True);assert not(o/'result.json').exists()
groups={
'matt':['grill-me','grilling','grill-with-docs','wayfinder','to-questionnaire','domain-modeling','research','codebase-design','prototype','improve-codebase-architecture','to-spec','to-tickets','triage','implement','tdd','implement-spec','diagnosing-bugs','code-review','pr','retro','handoff','writing-for-agents','wizard'],
'pstack':['research','how','why','figure-it-out','architect','tdd','swarm','poteto-mode','principle-fix-root-causes','create-verification-skill','maintain-verification-skill','principle-prove-it-works','principle-test-behavior-not-implementation','statechart','create-formal-verification-skill','maintain-formal-verification-skill','interrogate','reflect','blast-radius','principle-encode-lessons-in-structure','principle-model-the-domain','principle-boundary-discipline','principle-type-system-discipline','recall','ketchup','show-me-your-work'],
'orca':['spec-format','pr-review-checklist','release-readiness','release-notes-style','bug-reproduction','ci-failure-triage','issue-triage','orchestration','orca-cli']
}
sources={};entries=[]
for group,candidates in groups.items():
    root=getattr(a,group).resolve(strict=True);ls=license_info(root/'LICENSE')
    if group=='pstack':
        install=json.loads((root/'CODEX_INSTALLATION.json').read_text())
        meta={'kind':'installed local mirror; commit declared, not independently Git-verified','declaredMirrorRepo':install.get('repository'),'declaredCommit':install.get('commit'),'declaredUpstreamVersion':install.get('upstream_version'),'installationMetadataSHA':sha(root/'CODEX_INSTALLATION.json'),'declaredPriorFileHashesVerified':install.get('skill_files_hash_verified')}
        head=None
    else:
        head=git(root,['rev-parse','HEAD']).decode().strip()
        status=git(root,['status','--porcelain'])
        meta={'kind':'local Git source','commit':head,'worktreeClean':not bool(status)}
    sources[group]=dict(root=str(root),rootLicense=ls,**meta)
    lookup=named_files(root,group)
    for name in candidates:
        files=lookup.get(name,[])
        if isinstance(files,Path):files=[files]
        if not files:entries.append(dict(source=group,candidate=name,status='not-found-in-this-source'));continue
        for p in files:
            rel=str(p.relative_to(root));declared=None
            if p.name=='SKILL.md':
                first=p.read_text(errors='replace').splitlines()[:40]
                for l in first:
                    mt=re.match(r'^name:\s*(.*)$',l)
                    if mt:declared=mt.group(1).strip().strip(chr(34)).strip(chr(39));break
            frozen=git(root,['show',head+':'+rel]) if head else None
            entries.append(dict(source=group,candidate=name,path=rel,sha256=sha(p),declaredName=declared,
                commitBytesMatch=hashlib.sha256(frozen).hexdigest()==sha(p) if frozen is not None else None,
                licenseEvidence=nearest_licenses(p,root),sourceArtifact='native SKILL.md' if p.name=='SKILL.md' else 'embedded TS implementation; not directly a native Skill pack',
                adjacentFileCount=sum(x.is_file() for x in p.parent.rglob('*')) if p.name=='SKILL.md' else None,
                status='provenance-and-local-license-recorded; final selection/dependencies/runtime reuse not approved' if ls else 'license missing'))
own=['requirement-to-prd','ultra-backend-summary-design','design-doc-writer-reviewer','ais-backend-java-rules','ui-product-handoff','prototype-business-consistency-reviewer','codex-reviewer','source-driven-ui-test','willyou-browser-browser','willyou-browser-reproduce-bug','export-zentao-bugs','resolve-zentao-bug-round','willyou-project-db-diagnostics']
for n in own:
    found=[]
    for root in (a.codex_skills.resolve(),a.agent_skills.resolve()):
        p=root/n/'SKILL.md'
        if p.is_file():found.append(dict(path=str(p),sha256=sha(p),licenseEvidence=nearest_licenses(p,root/n)))
    entries.append(dict(source='local-installed',candidate=n,found=found,status='local installed provenance only; ownership and redistribution rights not assumed' if found else 'not found'))
by={}
for e in entries:
    if e.get('sha256') and e.get('declaredName'):
        by.setdefault(e['declaredName'],[]).append({'source':e['source'],'path':e['path'],'sha256':e['sha256']})
duplicates={k:v for k,v in by.items() if len(v)>1}
unvalidatedExternal=['Damian agent-skills','GitHub Spec Kit','Shipit','Herdr','Pi']
result=dict(scope='F39 named candidate source inventory only; not final built-in selection or legal clearance. Local fixed snapshots and license text identification; no source text archived.',sources=sources,entries=entries,duplicateDeclaredNames=duplicates,
 externalReferenceOnly=unvalidatedExternal,checks=[
  {'id':'L01','status':'passed' if all(x.get('rootLicense') for x in sources.values()) else 'failed','criterion':'local three reference roots provide actual license file and digest'},
  {'id':'L02','status':'passed' if all(x.get('commitBytesMatch') is True for x in entries if x.get('source') in ('matt','orca') and x.get('sha256')) else 'failed','criterion':'all found tracked candidate source bytes match the pinned Git commit'},
  {'id':'L03','status':'passed' if sources['pstack'].get('declaredCommit') else 'failed','criterion':'PStack mirror metadata and actual local skill SHA captured, upstream independent verification remains open'},
  {'id':'L04','status':'passed' if duplicates else 'failed','criterion':'detect duplicate declared names across candidate sources, require explicit selection/namespace/mandatory-rule handling'}],
 limitations=['Root MIT text is evidence, not final permission or legal advice; selected files and supporting dependencies/NOTICE need final review and include required notices.',
              'Embedded Orca TypeScript Skills are source reference only; not native packages.',
              'Local user-installed Skill rights are not assumed. External article-only projects not fetched, not selected for distribution.',
              'Actual native compatibility and model consumption of final official candidates depends on final selected template and task scope; do not execute arbitrary upstream instructions.'])
dump(o/'result.json',result);dump(o/'manifest.json',dict(files=[dict(path=x.name,bytes=x.stat().st_size,sha256=sha(x)) for x in sorted(o.iterdir()) if x.is_file() and x.name!='manifest.json']))
print(json.dumps({'entries':len(entries),'found':sum(bool(e.get('sha256') or e.get('found')) for e in entries),'duplicates':list(duplicates),'checks':result['checks']},ensure_ascii=False))
