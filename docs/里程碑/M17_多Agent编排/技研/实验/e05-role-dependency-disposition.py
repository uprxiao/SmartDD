#!/usr/bin/env python3
"""Join actual native role manifest with the bounded static source audit.

The result is a candidate dependency/action disposition checklist, not a
modified Skill, approved pack, or implementation. No upstream code executes.
"""
import argparse,copy,hashlib,json,shutil
from pathlib import Path
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):return json.loads(p.read_text())
def dump(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
a=argparse.ArgumentParser()
for n in ('root','out','audit','binding','catalog'):a.add_argument('--'+n,type=Path,required=True)
a=a.parse_args();root=a.root.resolve(strict=True);out=a.out.resolve()
assert str(root).startswith('/private/tmp/m17-') and out.is_relative_to(root) and out!=root and not out.exists()
out.mkdir();audit=read(a.audit);binding=read(a.binding)
# Exact names and role map are research candidates; this is no selection authority.
entries={x['stableSource']:dict(role=role,**x) for role,b in binding['roles'].items() for x in b['binding']['skills'] if x['stableSource']!='fixture:project-rule'}
def reconciled(audit,entries):
 return all((name:=source.split(':',1)[1]) in audit['selected'] and
            {x['path']:x['sha256'] for x in audit['selected'][name]['manifest']}==entry['files']
            for source,entry in entries.items()) and len(entries)==len(audit['selected'])==9
# These are explicit design dispositions, not a claim any named reference/dependency
# has already been loaded or is safe to execute as an unrestricted upstream flow.
dispositions={
('matt:grill-with-docs','grilling'):('adapt-to-host-decision','冻结待澄清项、本人回答与确认收据；不从节点自行开后台 Agent。'),
('matt:grill-with-docs','domain-modeling'):('adapt-to-versioned-local-artifacts','术语与 ADR 草案按宿主批准范围写到唯一阶段产物；依赖需最终选择、冻结及实测。'),
('matt:to-spec','setup-matt-pocock-skills'):('replace-with-host-config','本地规格草案和已确认输入；外部 issue tracker 配置/发布单独授权，不是 M17 前提。'),
('matt:to-tickets','setup-matt-pocock-skills'):('replace-with-host-plan','本地结构化 DAG 草案由宿主校验和真人确认，不自行建外部工单。'),
('matt:code-review','setup-matt-pocock-skills'):('replace-with-frozen-review-input','直接使用宿主冻结规格、commit、真实测试及项目规范；外部读取另授权，缺规格不通过。'),
('matt:implement','tdd'):('choose-and-freeze-explicit-reference','同名两源不得隐式解析；先批准所选版本及适配，使用宿主授权的本地测试。'),
('matt:implement','code-review'):('separate-actual-host-review-step','Worker 只产生代码及真实测试线索；独立评审由宿主另行分配，不能替代已确认 Gate。'),
('matt:retro','writing-for-agents'):('adapt-to-authorized-retrospective','限本次运行证据输出建议；修改全局规则、安装 Skill、外部操作须另授权。'),
('pstack:create-verification-skill','maintain-verification-skill'):('defer-optional-maintenance','维护能力不默认纳入首期执行；确有需求时另选冻结的受控能力和文件范围。')
}
edges={(e['from'],e['namedTarget']):e for e in audit['directNamedDependencies']}
def complete(ds):return set(ds)==set(edges)
assert reconciled(audit,entries) and complete(dispositions)
edge_list=[]
for edge,e in edges.items():
 source,target=edge;roles=[v['role'] for k,v in entries.items() if k.split(':',1)[1]==target]
 edge_list.append(dict(source=source,target=target,srcRole=entries[source]['role'],selectedTargetRoles=roles,kind=e['kind'],sourceLineSHA=e['lineSha'],
                       rawClosedForNine=bool(e.get('selectedDependencyClosedForNine')),disposition=dispositions[edge][0],
                       candidateHostContract=dispositions[edge][1],actualAdapterQualified=False))
# Even a dependency present somewhere in the pack does not prove the runtime
# role can invoke it or that doing so would respect host separation.
blockers=[{'source':e['source'],'target':e['target'],'reason':'unresolved-or-ambiguous' if not e['rawClosedForNine'] else 'cross-role-host-boundary'} for e in edge_list]
assert len(blockers)==9
# Release gate remains deliberately false: no approved adapted files, final
# licensing review, runtime evaluation or actual verified invocation exists.
required=['finalSelectionApproved','sourceAndNoticesQualified','hostAdaptedArtifactFrozen','dependencyRuntimeQualified','actualNativeModelConsumption','hostActionsAuthorized','independentReviewQualified']
status={k:False for k in required}
def releaseReady(s):return all(s.get(k) is True for k in required)
# Native catalogue enabled=true is a discovery fact, not authority to invoke.
# Correlate the original full-package metadata with actual role native RPC rows.
implicit=[]
for source,e in entries.items():
 name=source.split(':',1)[1];aentry=audit['selected'][name]
 if aentry['declaredFrontmatter'].get('disable-model-invocation')!='true' and aentry.get('openaiAllowImplicitInvocation')!='false':continue
 rows=[]
 rpc=a.catalog/f"codex-role-{e['role']}-rpc.json"
 for row in read(rpc):
  if row.get('direction')!='in':continue
  for item in row.get('message',{}).get('result',{}).get('data',[]):
   if not isinstance(item,dict):continue
   for sk in item.get('skills',[]):
    if sk.get('name')==name:rows.append({'name':name,'enabled':sk.get('enabled',True)})
 implicit.append({'source':source,'role':e['role'],'sourceExplicitOnly':True,'nativeCatalogEnabledObservations':rows,'catalogSHA':sha(rpc),'invocationAuthority':'not-established'})
assert len(implicit)==6 and all(x['nativeCatalogEnabledObservations'] and all(y['enabled'] for y in x['nativeCatalogEnabledObservations']) for x in implicit)
checks=[
 {'id':'S01','passed':reconciled(audit,entries),'fact':'all nine actual source file hashes match native binding and static audit'},
 {'id':'S02','passed':len(edges)==9 and len(blockers)==9,'fact':'raw role package not directly runnable: named-dependency or cross-role boundaries'},
 {'id':'S03','passed':complete(dispositions),'fact':'every observed named edge has one candidate disposition, not actual qualification'},
 {'id':'S04','passed':not complete(dict(list(dispositions.items())[1:])),'fact':'missing one observed disposition must not pass the checklist'},
 {'id':'S05','passed':not releaseReady(status),'fact':'no raw package promotion; all actual release prerequisites remain false'},
 {'id':'S06','passed':len(implicit)==6,'fact':'actual native catalogue enabled=true does not establish implicit invocation authority'}
]
assert all(x['passed'] for x in checks)
roles={source:{'role':e['role'],'revision':e['revision'],'treeSHA':e['treeSHA'],'sourceAdvice':audit['selected'][source.split(':',1)[1]]['classification']['advice']} for source,e in entries.items()}
dump(out/'result.json',{'scope':'read-only static disposition over actual package/source evidence; not final selection or runtime qualification','inputHashes':{'audit':sha(a.audit),'binding':sha(a.binding)},
 'roles':roles,'edges':edge_list,'rawCandidateRunnable':False,'rawBlockers':blockers,'candidatePlanCompleteForObservedNamedEdges':True,'allDynamicDependenciesProved':False,
 'explicitOnlyNativeCorrelation':implicit,'releaseStatus':status,'releaseReady':releaseReady(status),'checks':checks,'formalPassed':0,'modelCalls':0})
shutil.copyfile(Path(__file__),out/Path(__file__).name)
dump(out/'manifest.json',{'files':[{'path':p.name,'bytes':p.stat().st_size,'sha256':sha(p)} for p in sorted(out.iterdir()) if p.is_file() and p.name!='manifest.json']})
print('6/6 disposition audit observations; 0 actual release qualification, 0 model calls')
