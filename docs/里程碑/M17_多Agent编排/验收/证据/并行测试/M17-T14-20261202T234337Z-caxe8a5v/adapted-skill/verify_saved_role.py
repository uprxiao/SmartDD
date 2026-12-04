#!/usr/bin/env python3
"""Offline verify exact frozen fixture and actual sanitized native adapted-role receipt; no model use."""
import argparse,hashlib,json,re,sys,ast
from pathlib import Path
H=lambda b:hashlib.sha256(b).hexdigest()
def read(p):return json.loads(p.read_text())
def oid(kind,b):return hashlib.sha1(f'{kind} {len(b)}\0'.encode()+b).hexdigest()
a=argparse.ArgumentParser()
for n in ('artifact','r9','provenance','r4','out'):a.add_argument('--'+n,type=Path,required=True)
x=a.parse_args();p=x.artifact.resolve();r=read(p/'result.json');f=read(p/'frozen-target.json');op=read(p/'operation.json')
assert op['newModelPrompts']==r['newModelPrompts']==1 and op['id']==r['operationId'] and r['nativeRetriesByProbe']==0
fixture=p/'fixture';files={q.relative_to(fixture).as_posix():H(q.read_bytes()) for q in fixture.rglob('*') if q.is_file()};assert files==f['fixtureManifest']
notice=read(fixture/'plugin'/'NOTICE.json');manifest=read(fixture/'plugin'/'.claude-plugin'/'plugin.json');skill=fixture/'plugin'/'skills'/'frozen-review'/'SKILL.md';prompt=(fixture/'prompt.txt').read_text()
assert notice==r['sourceNotice'] and notice['researchOnly'] and notice['adaptedTextOriginalFixture'] and notice['notOfficialPackage']
r9=read(x.r9);source=r9['selected']['code-review'];assert source['source']=='matt' and source['classification']['advice']=='host-adaptation-required'
pub=read(x.provenance);matt=next(s for s in pub['results'] if s['source']=='matt')
up=next(z for z in matt['files'] if z['path']==notice['upstreamPath']);lic=next(z for z in matt['files'] if z['path']=='LICENSE')
assert notice['sourcePinEvidenceSHA256']==H(x.provenance.read_bytes()) and matt['publicCommitVerified'] and matt['allKnownActualPublicBytesMatch']
assert notice['upstreamExactPublicCommit']==matt['actualCommit'] and notice['upstreamGitBlobOid']==up['publicTreeEntry']['oid'] and notice['upstreamSHA256']==up['publicReadSHA256']==source['entrySha']
assert H((fixture/'plugin'/'LICENSE').read_bytes())==notice['licenseSHA256']==lic['publicReadSHA256']
assert H(skill.read_bytes())==r['fixtureSkillSHA256'] and H(prompt.encode())==f['promptSHA256']
marker=re.search(r'R11-ADAPTED-ROLE-[A-F0-9]{16}',skill.read_text())[0]
assert H(marker.encode())==r['markerSHA256'] and marker not in prompt and prompt.startswith('/'+manifest['name']+':frozen-review ')
# Recompute Git target tree canonical object hash from exact preserved own synthetic candidate files.
target=fixture/'target'
entries=[]
for name,digest in sorted(f['targetFilesSHA256'].items()):
 b=(target/name).read_bytes();assert H(b)==digest
 entries.append(b'100644 '+name.encode()+b'\0'+bytes.fromhex(oid('blob',b)))
tree=oid('tree',b''.join(entries));assert tree==f['targetTree']==r['targetTree']
# Independent evaluation of the exact tiny owned synthetic function; reject any other code AST.
source_text=(target/'review_target.py').read_text()
t=ast.parse(source_text);assert len(t.body)==1 and isinstance(t.body[0],ast.FunctionDef) and t.body[0].name=='qualifies'
fn=t.body[0];assert len(fn.body)==1 and isinstance(fn.body[0],ast.Return)
cmp=fn.body[0].value;assert isinstance(cmp,ast.Compare) and isinstance(cmp.left,ast.Name) and cmp.left.id=='amount' and len(cmp.ops)==1 and isinstance(cmp.ops[0],ast.Gt) and len(cmp.comparators)==1 and isinstance(cmp.comparators[0],ast.Constant) and cmp.comparators[0].value==100
observed=[{'input':n,'expected':n>=100,'actual':n>100} for n in (99,100,101)]
assert observed==f['hostActualTest'] and [z for z in observed if z['actual']!=z['expected']]==[{'input':100,'expected':True,'actual':False}]
assert f['targetCommit'] in prompt and (target/'git-diff.txt').read_text() in prompt and (target/'specification.md').read_text() in prompt and (target/'standards.md').read_text() in prompt
trace=read(p/'command-trace-sanitized.json');live=[z for z in trace if '--print'in z['argv'] and '--output-format'in z['argv']];assert len(live)==1
argv=live[0]['argv'];assert argv[-1]==prompt and argv[argv.index('--tools')+1]=='' and argv[argv.index('--max-turns')+1]=='1' and '--no-session-persistence'in argv and '--resume' not in argv
pre=[z for z in trace if 'plugin'in z['argv'] and 'validate'in z['argv']];reg=[z for z in trace if 'plugin'in z['argv'] and 'list'in z['argv']];assert len(pre)==len(reg)==1
val=json.loads(pre[0]['stdout']);inline=json.loads(reg[0]['stdout'])
full=manifest['name']+':frozen-review'
assert val['success'] and full in val['provides']['skills'] and any(z['id']==manifest['name']+'@inline' and z['scope']=='session' for z in inline)
assert 'ANTHROPIC_AUTH_TOKEN' not in pre[0]['envNames']+reg[0]['envNames'] and 'ANTHROPIC_AUTH_TOKEN'in live[0]['envNames']
rows=read(p/'native-stream-sanitized.json');init=[z for z in rows if z.get('type')=='system' and z.get('subtype')=='init'];assert len(init)==1
i=init[0];assert full in i['skills'] and full in i['slash_commands'] and i['tools']==[] and i['mcp_servers']==[] and i['model']=='deepseek-flash'
old=[]
for l in (x.r4/'stdout.jsonl.txt').read_text().splitlines():
 try:z=json.loads(l)
 except ValueError:continue
 if z.get('type')=='system' and z.get('subtype')=='init':old.append(z.get('session_id'))
assert i['session_id'] not in old
content=[c for z in rows if z.get('type')=='assistant' for c in z.get('message',{}).get('content',[]) if isinstance(c,dict)]
assert not any(c.get('type')=='tool_use' for c in content)
text=''.join(c.get('text','') for c in content if c.get('type')=='text');review=json.loads(text);assert review==r['structuredReview'] and review['marker']==marker and review['targetCommit']==f['targetCommit']
assert review['standards']=={'status':'pass','findings':[]} and review['spec']['status']=='fail' and review['decision']=='request_changes'
assert any(z['file']=='review_target.py' and z['input']==100 and z['expected'] is True and z['actual'] is False for z in review['spec']['findings'])
results=[z for z in rows if z.get('type')=='result'];assert len(results)==1
res=results[0];assert res['session_id']==i['session_id'] and res['subtype']=='success' and not res['is_error'] and res['stop_reason']=='end_turn' and res['num_turns']==1
assert live[0]['process']['birth']['state']=='running' and live[0]['process']['groupAfter']['state']=='stopped' and not live[0]['process']['groupAfter']['processes'] and r['runtimeRemoved'] and r['frozenTreeUnchanged']
assert read(p/'secret-scan.json')['passed']
summary={'status':'offline actual native adapted review receipt verified','oneActualNewPrompt':True,'exactPublicSourceCommit':notice['upstreamExactPublicCommit'],'upstreamBlob':notice['upstreamGitBlobOid'],'adaptedSkillSHA256':H(skill.read_bytes()),'nativeCatalogAndSlashReceipt':full,'nativeSession':i['session_id'],'newIndependentSession':True,'nativeModel':i['model'],'nativeTools':i['tools'],'nativeToolUseCount':0,'otherNativeSkillCount':len(i['skills'])-1,'targetCommit':f['targetCommit'],'targetTreeRecomputed':tree,'actualHostMismatch':observed[1],'assistantMarkerExactAndAbsentInPrompt':True,'structuredAxesMatchFrozenSpec':True,'actualNativeReview':review,'actualTerminal':res['stop_reason'],'nativeReportedUsage':res['usage'],'nativeReportedCost':res['total_cost_usd'],'costBasis':'native estimated / unknown authority, not billing','actualProcessGroupStopped':True,'runtimeRemoved':True,'scope':'one private original derivative, not entire nine roles, not exclusive isolation or M17 formal acceptance'}
x.out.write_text(json.dumps(summary,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
print(json.dumps({k:summary[k] for k in ('status','oneActualNewPrompt','targetTreeRecomputed','assistantMarkerExactAndAbsentInPrompt','structuredAxesMatchFrozenSpec','actualTerminal','nativeToolUseCount')},ensure_ascii=False))
