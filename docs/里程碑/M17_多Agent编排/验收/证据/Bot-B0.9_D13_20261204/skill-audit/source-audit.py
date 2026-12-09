#!/usr/bin/env python3
"""Reconcile the current demo Bot IDs with D06 prior verified source hashes.
Read only bounded source package roots; do not execute or install third-party code."""
import hashlib,json,os,subprocess
from pathlib import Path
repo=Path('/Users/liubu/hx/4.uprxiao/SmartDD')
out=Path('/tmp/d13-skill-audit')
prior=repo/'docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-T17-20261203T032204Z-9_3hc1ob'
def load(p): return json.loads(p.read_text())
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def dump(fname,obj): (out/fname).write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n')
bot=load(out/'bot-definitions.json')
inv=load(prior/'source-contract/inventory-001.json')
active=load(prior/'official-method-reconciliation.json')['activeTemplate']
roots={'matt':Path('/Users/liubu/hx/3.GitHubProject/mattpocock-skills'),'pstack':Path('/Users/liubu/.codex/skills/pstack-backnotprop')}
pkgs={p['name']:{'source':p['source'],'path':p['path'],'group':p['group'],'files':p['files'],'treePrior':p['packageTreeSHA256'],'manifest':'source-contract/inventory-001.json'} for p in inv['packages'] if p['name'] in active}
for manifest in ['source-public-crosscheck/bounded-plan.json','source-diagnosing-bugs/bounded-plan.json']:
    j=load(prior/manifest)
    for source,s in j['sources'].items():
        for path,p in s['packages'].items():
            name=p['name']
            if name not in pkgs and name in active:
                pkgs[name]={'source':source,'path':path,'group':p['group'],'files':p['files'],'manifest':manifest}
assert set(pkgs)==set(active)
bindings={}
for folder in ['real-pairs','real-chain']:
    b=load(prior/folder/'skill-bindings.json')
    for item in b.get('bindings',b.get('mounts',[])):
        name=item['source'].removeprefix('matt-').removeprefix('pstack-')
        path=prior/folder/(item.get('path') or item['mountedRelativePath'])
        bindings.setdefault(name,[]).append({'name':item['name'],'researchPath':str(path.relative_to(repo)),'declaredSHA256':item['sha256'],'actualSHA256':sha(path),'match':sha(path)==item['sha256']})
all_results=[]
for name,p in sorted(pkgs.items()):
    root=roots[p['source']]
    pkg=root/p['path']
    # Compare explicitly enumerated regular files only. File names and hashes, never contents.
    expected={i['path']:i for i in p['files']}
    actual={str(q.relative_to(root)):q for q in pkg.rglob('*') if q.is_file() and not q.is_symlink()} if pkg.is_dir() else {}
    digest_records=[]
    for rel,entry in sorted(expected.items()):
        path=root/rel
        actual_sha=sha(path) if path.is_file() and not path.is_symlink() else None
        file_mode_exec=bool(path.stat().st_mode&0o111) if actual_sha else None
        digest_records.append({'path':rel,'sha256Expected':entry['sha256'],'sha256Actual':actual_sha,'bytes':path.stat().st_size if actual_sha else None,'modeMatch':file_mode_exec==entry['executable'],'match':actual_sha==entry['sha256'] and file_mode_exec==entry['executable']})
    extra=sorted(set(actual)-set(expected))
    missing=sorted(set(expected)-set(actual))
    users=[b['id'] for b in bot['bots'] if name in b['skills']]
    record={'name':name,'group':p['group'],'source':p['source'],'commit':inv['sources'][p['source']]['commit'],'sourcePackagePath':p['path'],'localRoot':str(root),'priorManifest':p['manifest'],'priorManifestSHA256':sha(prior/p['manifest']),'priorPackageTreeSHA256':p.get('treePrior'),'packageFileSetSHA256':hashlib.sha256(json.dumps([[d['path'],d['sha256Actual']] for d in digest_records],separators=(',',':')).encode()).hexdigest(),'entrySHA256':next((d['sha256Actual'] for d in digest_records if d['path']==p['path']+'/SKILL.md'),None),'allMatch':not extra and not missing and all(d['match'] for d in digest_records),'expectedFiles':len(expected),'actualFiles':len(actual),'extra':extra,'missing':missing,'botIds':users,'currentResearchAdaptationEvidence':bindings.get(name,[]),'fileChecks':digest_records}
    all_results.append(record)
# Known category drift from static production repository manifest (not daily registry).
standard=repo/'resources/standard-skills'
official=set(active)
mounted=set(m for b in bot['bots'] for m in b['skills'])
team_members={b['id']:[t['id'] for t in bot['teams'] if b['id'] in t['definitionIds']] for b in bot['bots']}
by_name={p['name']:p for p in all_results}
bots=[]
for b in bot['bots']:
    bots.append({'id':b['id'],'name':b['name'],'roles':b['roleIds'],'modelId':b['modelId'],'profileId':b['profileId'],'demoModelAliasOnly':True,'teamMembership':team_members[b['id']],'methods':[{'name':m,'frozenSource':by_name[m]['source'] if m in by_name else None,'entrySHA256':by_name[m]['entrySHA256'] if m in by_name else None,'sourceAvailableAndExact':by_name[m]['allMatch'] if m in by_name else False,'researchAdaptationEvidence':by_name[m]['currentResearchAdaptationEvidence'] if m in by_name else [],'status':'verified_source_candidate_not_installed' if m in by_name else 'placeholder_missing_official_source'} for m in b['skills']]})
dump('source-mapping.json',{'scope':'D13 source byte/hash and exact Bot method reconciliation; no model or third-party script/network, no product installation, no daily registry scan','repoHead':subprocess.check_output(['git','-C',str(repo),'rev-parse','HEAD'],text=True).strip(),'mattActualHead':subprocess.check_output(['git','-C',str(roots['matt']),'rev-parse','HEAD'],text=True).strip(),'pstack':{'mirror':str(roots["pstack"]),'priorPin':inv['sources']['pstack']['commit'],'notGitVerifiedNow':True},'priorCompletePublicCorrelation':{'coreAndConditionalExceptDiagnosingBugs':load(prior/'source-public-crosscheck/verify-saved-003.json')['allActiveCandidatePacksWithR11'],'diagnosingBugsPriorComplete':load(prior/'source-diagnosing-bugs/verify-003.json')['actual']['fullPackage']},'packageCount':len(all_results),'allLocalExactMatches':sum(p['allMatch'] for p in all_results),'methodsActuallyUsedByAnyBot':sorted(mounted&official),'methodsNotMounted':sorted(official-mounted),'placeholderNames':sorted(mounted-official),'productionStandardSkills':[{'name':p.parent.name,'sha256':sha(p)} for p in sorted(standard.glob('*/SKILL.md'))],'packages':all_results,'bots':bots})
print('source packages',len(all_results),'exact:',sum(p['allMatch'] for p in all_results),'files:',sum(p['expectedFiles'] for p in all_results))
for p in all_results:
 print(p['name'],p['source'],p['group'],p['allMatch'],p['expectedFiles'],p['entrySHA256'][:12] if p['entrySHA256'] else None,'adaptation receipts',len(p['currentResearchAdaptationEvidence']))
print('mounted official',len(mounted&official),'placeholders',sorted(mounted-official),'unused',sorted(official-mounted))
assert all(p['allMatch'] for p in all_results), 'source drift'
