#!/usr/bin/env python3
"""Read-only cross-round evidence integrity and requirement/acceptance reference audit.

Verifies bytes/index/links, not correctness of claims or actual formal acceptance.
Never changes the historical evidence or upgrades an unresolved result.
"""
import argparse,hashlib,json,re,subprocess,shutil,struct
from pathlib import Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def load(p):return json.loads(p.read_text())
def dump(p,d):p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
a=argparse.ArgumentParser()
for n in ('repo','root','out','input'):a.add_argument('--'+n,required=True,type=Path)
a=a.parse_args();repo=a.repo.resolve(strict=True);root=a.root.resolve(strict=True);out=a.out.resolve()
assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and out!=root and not out.exists()
out.mkdir()
for l in (a.input/'SHA256.txt').read_text().splitlines():h,n=l.split(maxsplit=1);assert sha(a.input/n)==h
d=repo/'docs/里程碑/M17_多Agent编排';index=load(d/'验收/并行测试分组.json')
history=[x for x in index['technicalRounds'] if int(x['runId'].split('-')[1][1:])<=11]
assert len(history)==9
# Git index object identity, verified without altering staged or working-tree files.
fmt=subprocess.check_output(['git','-C',str(repo),'rev-parse','--show-object-format'],text=True).strip()
assert fmt in ('sha1','sha256')
raw=subprocess.check_output(['git','-C',str(repo),'ls-files','-s','-z','--',str(d.relative_to(repo)),'prototypes/m6-codex'])
staged={}
for s in raw.split(b'\0'):
 if not s:continue
 meta,name=s.decode('utf8').split('\t',1);mode,oid,stage=meta.split()
 if stage=='0':staged[name]=oid
def stageok(p):
 b=p.read_bytes();oid=hashlib.new(fmt,b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()
 return staged.get(p.relative_to(repo).as_posix())==oid
def within(base,p):
 return p.is_file() and not p.is_symlink() and p.resolve().is_relative_to(base.resolve())
rounds=[];issues=[];legacy=[];historicalNavigation=[];manifest_count=0
def issue(r,kind,detail):issues.append({'round':r,'kind':kind,'detail':detail})
for t in history:
 r=t['runId'];ev=d/'验收/证据/并行测试'/r;rec=d/'验收/并行测试/轮次'/r/'轮次记录.json';q=load(rec);m=ev/'manifest.json';mf=load(m)
 if q['state']!='archived_resources_released':issue(r,'round-state',q['state'])
 if q.get('evidence_manifest_sha256') and q['evidence_manifest_sha256']!=sha(m):issue(r,'round-manifest-sha-mismatch',q['evidence_manifest_sha256'])
 if not stageok(m):issue(r,'round-manifest-index-drift',str(m.relative_to(repo)))
 if not stageok(rec):issue(r,'round-record-index-drift',str(rec.relative_to(repo)))
 seen=set();size_proofs=0;checked=0
 for f in mf['files']:
  n=f['path'];p=ev/n
  if n in seen:issue(r,'duplicate-manifest-entry',n);continue
  seen.add(n)
  if not within(ev,p):issue(r,'missing-or-outside-file',n);continue
  if sha(p)!=f['sha256']:issue(r,'archive-digest-mismatch',n);continue
  if 'bytes' in f:
   size_proofs+=1
   if p.stat().st_size!=f['bytes']:issue(r,'archive-size-mismatch',n);continue
  if not stageok(p):issue(r,'archive-index-drift',n);continue
  checked+=1
 extras=sorted(p.relative_to(ev).as_posix() for p in ev.rglob('*') if p.is_file() and p!=m and p.relative_to(ev).as_posix() not in seen)
 if extras:issue(r,'unlisted-round-files',extras)
 groups=[]
 planned={g['id']:g for g in t['groups']};actual={g['id']:g for g in q['groups']}
 if set(planned)!=set(actual):issue(r,'group-id-mismatch',{'index':sorted(planned),'round':sorted(actual)})
 for gid,g in actual.items():
  p=(repo/g['evidence']).resolve();want=g.get('manifest_sha256')
  if not p.is_dir() or not p.is_relative_to(ev.resolve()):issue(r,'group-evidence-path-invalid',gid);continue
  if g['state']!='released':issue(r,'group-not-released',gid)
  if planned.get(gid,{}).get('cases')!=g.get('cases'):issue(r,'group-cases-index-mismatch',gid)
  if planned.get(gid,{}).get('state')!=g.get('state'):
   legacy.append({'round':r,'group':gid,'indexState':planned.get(gid,{}).get('state'),'recordState':g.get('state'),'note':'historical grouping index may lack latest state; round record is authority'})
  if not want:legacy.append({'round':r,'group':gid,'note':'legacy group record has no independent manifest digest; top-level round manifest still checked'})
  hits=[]
  if want:
   hits=[x.relative_to(ev).as_posix() for x in p.rglob('*') if x.is_file() and 'manifest' in x.name.lower() and sha(x)==want]
   if not hits:issue(r,'group-manifest-identity-not-located',gid)
  groups.append({'id':gid,'expectManifestSHA':want,'matchedManifestPaths':hits,'released':g.get('state')=='released'})
 inputs=[];inp=ev/'input'
 for l in (inp/'SHA256.txt').read_text().splitlines():
  h,n=l.split(maxsplit=1);x=inp/n
  if not within(inp,x) or sha(x)!=h:issue(r,'frozen-input-mismatch',n);continue
  relation=None
  if n in ('R0.3.md','需求.md'):relation=d/'需求.md'
  elif re.fullmatch(r'T0\.\d+\.md',n):
   ver=n[:-3];c=list((d/'技研/历史').glob('技术方案_'+ver+'_*.md'));relation=c[0] if len(c)==1 else None
  elif re.fullmatch(r'A0\.\d+\.md',n):
   ver=n[:-3];c=list((d/'验收/历史').glob('测试用例_'+ver+'_*.md'));relation=c[0] if len(c)==1 else None
  elif n=='技术方案.md':
   c=list((d/'技研/历史').glob('技术方案_T0.3_*.md'));relation=c[0] if len(c)==1 else None
  relationNote=None
  same=sha(relation)==h if relation else None
  if relation and not same:
   # Allow only the exact historical navigation-only changes observed in first
   # audit, without modifying or claiming byte equality of original freeze.
   # No substantive requirement lines may differ.
   if n in ('R0.3.md','需求.md'):
    a_lines=x.read_text().splitlines();b_lines=relation.read_text().splitlines()
    ah=[z for z in a_lines if z.startswith('- 历史修订：')];bh=[z for z in b_lines if z.startswith('- 历史修订：')]
    if len(ah)==len(bh)==1 and [z for z in a_lines if z not in ah]==[z for z in b_lines if z not in bh]:
     relationNote='requirement body exact after excluding one revision-navigation history line'
   elif n=='技术方案.md' and r.startswith('M17-T03-'):
    def norm(text,base):
     def replace(m):
      target=m.group(2)
      if target.startswith(('http://','https://','mailto:','#')):return m.group(0)
      dest,sep,anchor=target.partition('#')
      return '['+m.group(1)+']('+str((base/dest).resolve())+(sep+anchor if sep else '')+')'
     return re.sub(r'\[([^\]]+)\]\(([^)]+)\)',replace,text)
    if norm(x.read_text(),d/'技研')==norm(relation.read_text(),relation.parent):
     relationNote='T0.3 archive moved; only local Markdown target relative path corrections resolve to same actual referenced files'
   if relationNote:historicalNavigation.append({'round':r,'file':n,'frozenSHA':h,'currentOrArchiveSHA':sha(relation),'comparison':relationNote})
   else:issue(r,'history-source-drift',n)
  inputs.append({'name':n,'sha256':h,'linkedHistoryOrCurrent':relation.relative_to(repo).as_posix() if relation else None,'sameBytes':same,'historyNavigationOnly':relationNote})
 manifest_count+=len(seen)
 rounds.append({'runId':r,'manifestSHA':sha(m),'entries':len(seen),'verifiedIndexAndBytes':checked,'sizeProofs':size_proofs,'unlisted':extras,'groups':groups,'inputs':inputs,'formalPassedRecorded':q.get('formalPassed'),'recordState':q['state']})
# P0.4 is a separate prototype round, never included in the formal A count.
pr='M17-P04-20261202T101500Z-RoERwi'
prec=load(d/'验收/并行测试/轮次'/pr/'轮次记录.json')
proto=d/'验收/证据/P0.4';protoroot=repo/'prototypes/m6-codex'
proto_results=[]
def check_proto_manifest(base,expected,label):
 m=base/'manifest.json';j=load(m);checked=0
 if sha(m)!=expected:issue(pr,'prototype-manifest-drift',label)
 if not stageok(m):issue(pr,'prototype-manifest-index-drift',label)
 for row in j['files']:
  p=base/row['path']
  if not within(base,p) or sha(p)!=row['sha256'] or not stageok(p):issue(pr,'prototype-evidence-mismatch',str(p.relative_to(repo)));continue
  checked+=1
 return {'label':label,'manifestSHA':sha(m),'entries':len(j['files']),'verified':checked}
for g in prec['groups']:
 if 'attempts' in g:
  for row in g['attempts']:
   base=d/row['evidence'];proto_results.append(check_proto_manifest(base,row['manifestSha256'],g['id']+'-'+str(row['attempt'])))
 else:
  # UI/regression point to the same manifest; verify once.
  if not any(x['label']=='P0.4-UI-and-regression' for x in proto_results):proto_results.append(check_proto_manifest(d/g['evidence'],g['manifestSha256'],'P0.4-UI-and-regression'))
  if g['manifestSha256']!=sha(proto/'manifest.json'):issue(pr,'prototype-shared-manifest-reference-mismatch',g['id'])
proto_source=[]
for l in (d/'原型/源文件SHA256_P0.4.txt').read_text().splitlines():
 h,n=l.split(maxsplit=1);p=protoroot/n
 ok=within(protoroot,p) and sha(p)==h and stageok(p)
 proto_source.append({'path':n,'expectedSHA':h,'verified':ok})
 if not ok:issue(pr,'prototype-source-drift',n)
shots=[]
for x in load(proto/'screenshots.json'):
 p=d/'原型/截图/P0.4'/x['file']
 ok=within(d,p) and sha(p)==x['sha256'] and stageok(p)
 dims=None
 if ok:
  b=p.read_bytes();dims=list(struct.unpack('>II',b[16:24])) if b[:8]==b'\x89PNG\r\n\x1a\n' and b[12:16]==b'IHDR' else None
  ok=dims==[x['width'],x['height']]
 if not ok:issue(pr,'prototype-screenshot-integrity',x['file'])
 shots.append({'file':x['file'],'verified':ok,'dimensions':dims,'sha256':x['sha256']})
prototype={'scope':'P0.4 historical synthetic UI/model evidence, byte identity only; no new visual review or formal App','manifests':proto_results,'frozenCurrentSource':proto_source,'screenshots':shots}
# Current authoritative docs only (historical snapshots remain unchanged).
docs=['README.md','需求.md','技研/技术方案.md','验收/测试用例.md','验收/执行与缺陷记录.md','调研/README.md','原型/原型说明与变更.md']
links=[]
for name in docs:
 p=d/name
 if not p.is_file():issue('current','document-missing',name);continue
 for lineno,line in enumerate(p.read_text().splitlines(),1):
  for target in re.findall(r'\[[^\]]+\]\(([^)]+)\)',line):
   if target.startswith(('http://','https://','mailto:','#')):continue
   dest=target.split('#',1)[0]
   if not dest:continue
   q=(p.parent/dest).resolve()
   if not q.exists():links.append({'document':name,'line':lineno,'target':target})
for l in links:issue('current','local-link-missing',l)
# Requirement-to-A reference mapping (structural only).
req=(d/'需求.md').read_text()
reqids=sorted(set(re.findall(r'(?m)^\| (R\d{2}) \|',req)+re.findall(r'(?m)^#{2,4}\s+(R\d{2})\b',req)+re.findall(r'(?m)^\*\*(R\d{2})\s',req)))
accept=(d/'验收/测试用例.md').read_text();cases={}
for line in accept.splitlines():
 m=re.match(r'^\| (A\d{2}) \|([^|]+)\|([^|]+)\|(.+)$',line)
 if m:
  id,refs,layer,rest=m.groups()
  if id in cases:issue('current','duplicate-acceptance-id',id)
  cases[id]={'requirements':sorted(set(re.findall(r'R\d{2}',refs))),'layers':layer.strip(),'fieldCount':len(line.strip('|').split('|'))}
# R15/R16 may be separately headed/narrative; count the current explicit IDs
# in all requirement prose, not fabricate from candidate references.
req_all=sorted(set(re.findall(r'\bR\d{2}\b',req)))
mapping={r:sorted(c for c,v in cases.items() if r in v['requirements']) for r in req_all}
for r,cs in mapping.items():
 if not cs:issue('current','requirement-without-acceptance-reference',r)
if len(cases)!=28:issue('current','acceptance-case-count',len(cases))
if mapping.get('R16')!=['A13'] or cases.get('A13',{}).get('layers')!='—':issue('current','deferred-R16-boundary',mapping.get('R16'))
e_ids=sorted(set(re.findall(r'(?m)^\| (E\d{2}) \|',(d/'技研/技术方案.md').read_text())))
if len(e_ids)!=11:issue('current','technical-specialty-count',e_ids)
data={'scope':'read-only archive byte/staged identity, historical inputs, group state, local reference coverage; no verification of semantic success or real model/actual App',
 'prototype':prototype,'rounds':rounds,'totalManifestEntries':manifest_count,'issues':issues,'legacyCoverageNotes':legacy,'historicalNavigationOnlyDifferences':historicalNavigation,
 'requirementTableAndHeadingIds':reqids,'allRequirementIds':req_all,'acceptanceCases':cases,'requirementToAcceptance':mapping,'technicalSpecialties':e_ids,'missingLocalLinks':links,
 'formalAcceptanceQualifiedByThisAudit':0,'realModelCalls':0}
dump(out/'result.json',data);shutil.copyfile(Path(__file__),out/Path(__file__).name)
dump(out/'manifest.json',{'files':[{'path':p.name,'bytes':p.stat().st_size,'sha256':sha(p)} for p in sorted(out.iterdir()) if p.is_file() and p.name!='manifest.json']})
print(json.dumps({'rounds':len(rounds),'entries':manifest_count,'issues':issues,'legacyNotes':len(legacy),'prototypeSource':len(proto_source),'prototypeScreenshots':len(shots),'req':len(req_all),'cases':len(cases),'E':len(e_ids)},ensure_ascii=False))
raise SystemExit(1 if issues else 0)
