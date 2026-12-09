#!/usr/bin/env python3
'''Static pinned-source dependency inventory, not execution or legal clearance.'''
from pathlib import Path
import json,re,hashlib
R=Path('/Users/liubu/hx/4.uprxiao/SmartDD'); E=Path('/tmp/d15-root/evidence');src=json.loads((R/'docs/里程碑/M17_多Agent编排/验收/证据/Bot-B0.9_D13_20261204/skill-audit/source-mapping.json').read_text());catalog=json.loads((E/'catalog.json').read_text()); known={p['method'] for p in catalog['packages']};rows=[]
for m in src['packages']:
 p=Path(m['localRoot'])/m['sourcePackagePath'];entry=p/'SKILL.md';t=entry.read_text(errors='strict');links=[]
 for v in re.findall(r'\]\(([^)\s]+)\)',t):
  if v.startswith(('http:','https:','#','mailto:')):continue
  target=v.split('#')[0];q=(p/target).resolve();inside=q.is_relative_to(p.resolve());links.append({'relative':target,'insidePackage':inside,'exists':q.exists()})
 refs=sorted(set(re.findall(r'Skill(?: tool)?\s+(?:with|named)\s+["`\']([a-zA-Z0-9_-]+)["`\']',t,re.I)))
 # Distinguish original helper dependencies from curated host methods. A text match is not dynamic tooling proof.
 capability_categories={k:bool(re.search(pat,t,re.I)) for k,pat in {'external_tracker':'issue tracker|jira|linear|github issue','subagent_control':'sub.agent|background agent|spawn','shell_or_scripts':r'\b(?:shell|script|command|CLI)\b|```(?:sh|bash)','repo_writes':r'\b(?:commit|publish|write|update|edit)\b','formal_tooling':r'\b(?:TLA\+|TLC|statechart|solver)\b','network_or_external':r'external|\bAPI\b|https?://'}.items()}
 cand=next(x for x in catalog['packages'] if x['method']==m['name']);cp=E/cand['path'];assert 'CHECKS.md' in (cp/'SKILL.md').read_text() and (cp/'CHECKS.md').is_file();let={k:cand['files'][k]==hashlib.sha256((cp/k).read_bytes()).hexdigest() for k in cand['files']};assert all(let.values())
 rows.append({'method':m['name'],'sourceFiles':m['expectedFiles'],'originalRelativeReferences':links,'namedSkillReferences':[{"name":x,"candidateAvailable":x in known} for x in refs],'staticCapabilityCategoryMentions':capability_categories,'sourceConditionalDependenciesNotAutomaticallyExecuted':True,'candidateOnlyRequiredSupport':'CHECKS.md exact hash; package NOTICE/License; host-selected explicit project facts/evidence','candidateExternalActions':'none','candidateAllFilesMatch':let})
(E/'source-dependency-inventory.json').write_text(json.dumps({'scope':'static pinned SKILL.md links/named reference patterns and policy category mentions; not complete parser of upstream instructions or dynamic dependency proof. Curated D15 packages only text and exact support, original raw dependencies excluded, final full upstream features not claimed.','methods':rows},indent=2,ensure_ascii=False)+'\n');print('entries',len(rows),'named refs',sum(len(r['namedSkillReferences']) for r in rows),'relative refs',sum(len(r['originalRelativeReferences']) for r in rows),'scope categories audited')
