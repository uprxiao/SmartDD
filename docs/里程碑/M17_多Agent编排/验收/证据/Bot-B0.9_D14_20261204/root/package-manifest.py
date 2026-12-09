import json,pathlib,re,hashlib,sys
p=pathlib.Path('docs/里程碑/M17_多Agent编排/验收/证据/Bot-B0.9_D13_20261204')
source=json.loads((p/'skill-audit/source-mapping.json').read_text())
paths=sorted(list((p/'team-chain').rglob('SKILL.md'))+list((p/'conditional').rglob('SKILL.md')))
sha=lambda s:hashlib.sha256(s).hexdigest()
rows=[]
for x in source['packages']:
 candidates=[q for q in paths if x['entrySHA256'] in q.read_text()]
 assert candidates,x['name']
 q=candidates[0]; body=q.read_bytes(); name=re.search(r'^name: (.+)$',body.decode(),re.M)[1]
 rows.append(dict(id='research-'+x['name'],method=x['name'],name=name,source=x['source'],sourceCommit=x['commit'],sourceEntrySHA256=x['entrySHA256'],sourcePackagePath=x['sourcePackagePath'],sourcePackageSHA256=x['priorPackageTreeSHA256'],roleEvidencePath=str(q),adapterSHA256=sha(body),version='0.0.1-research',distribution='not-approved; exact D13 research adapter only',conditional=x['name'] in source['methodsNotMounted']))
assert len(rows)==26 and len({r['id'] for r in rows})==26 and len({r['name'] for r in rows})==26
out={'scope':'candidate catalog only; actual D13 research adapters; no license approval, raw third-party install or product release','packages':rows,'unresolvedPlaceholders':source['placeholderNames']}
pathlib.Path('/tmp/d14-root/evidence/catalog.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print('mapped',len(rows),'unique research adapters, conditional',sum(x['conditional'] for x in rows))
