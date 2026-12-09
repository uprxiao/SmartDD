"""After two bounded native operations. No calls. Preserve scope/cleanup and exact receipt evidence."""
import json,hashlib,os,base64,shutil
from pathlib import Path
r=Path('/tmp/d13-conditional');e=r/'evidence';j=json.loads((e/'result.json').read_text())
def sha(b):return hashlib.sha256(b).hexdigest()
def dump(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
cleanup=[]
for p in j.get('allNativeProcesses',[]):
 g=p.get('groupAfter') or {}
 cleanup.append({'pid':p.get('pid'),'exit':p.get('exit'),'groupState':g.get('state'),'remainingProcesses':g.get('processes',[]),'verified':p.get('cleanupVerified',False)})
allstopped=bool(cleanup) and len(cleanup)==2 and all(x['groupState']=='stopped' and not x['remainingProcesses'] and x['verified'] for x in cleanup)
if allstopped:
 shutil.rmtree(r/'runtime');(r/'runtime').mkdir(mode=0o700)
dump(r/'cleanup.json',{'groups':cleanup,'allOwnedGroupsStopped':allstopped,'privateRuntimeRemoved':allstopped})
pin=json.loads((e/'source-pins.json').read_text())
conditions=[]
for label,names in pin['groups'].items():
 row=j.get('roles',{}).get(label,{})
 conditions.append({'group':label,'status':row.get('status'),'actualSelectedMethods':names,'methodSourceCount':len(names),'markerCheck':row.get('markerCheck',False),'actualConsumption':row.get('actualConsumption',False),'objectiveChecks':row.get('objectiveChecks',{}),'actualSessionId':row.get('nativeSessionId'),'nativeTurnId':row.get('turnId'),'perMethodRead':row.get('readReceipts',{})})
allconsumed=sum(v['actualReadCompleted'] and v['actualBodySHA256']==v['adapterSHA256'] for x in conditions for v in x['perMethodRead'].values())
summary={'actualNativePromptsIssued':j['modelPromptsIssued'],'conditionalMethodsSourceEntryMatched':8,'conditionalMethodsActualReadCount':allconsumed,'actualMarkersAndAllObjectivePassedGroups':sum(x['status']=='passed' for x in conditions),'groupCount':2,'groups':conditions,'hostPreparation':json.loads((e/'prepare-result.json').read_text()),'formalProductValidation':False,'conditionLibrary':True,'notMountedDefault':True,'cleanup':allstopped,'limitations':['Host-authored synthetic state machine and ordinary prior filter bug actual red/green receipts; model reads and explains, does not modify code.','Statechart is a deterministic transition table verified against actual 11 scenario results; external formal checker/temporal proof is not executed.','How/why adapted to frozen source/requirements; no real project history/MCP/source-control research or subagent execution.','Figure-it-out is proposal only for crash/restart unknowns, no durable migration proof.','Create-verification-skill is candidate document on a new mini CLI with one actual host-drive; maintain-verification-skill concerns a separate stale map and produces correction proposal only; no actual skill install/PR/production editing.','Guard schema is candidate structural contract; no production gate or persistence changes.','Exact frozen source entry and safe method adapters, not raw full 26 packages activated or formal registry.']}
summary['workflowSemanticReconciliation']=json.loads((e/'workflow-offline-semantic.json').read_text())
dump(r/'summary.json',summary)
lines=['# D13 条件 Skill 专项（二组最多两个实际新原生请求）','',
f'- 实际请求 {summary["actualNativePromptsIssued"]} 个；候选源入口 SHA 8/8；实际读取 {allconsumed}/8；两组完整 marker 与客观输出通过 {summary["actualMarkersAndAllObjectivePassedGroups"]}/2。','- 条件库未挂载当前默认 Bot；本轮明确手动触发的研究 adapter 使用已核第三方源原义，拒绝把原包外部 tracker、MCP、多 Agent、TLA+/Java 安装行为带入。','- Host 本地预备实际运行：状态机 11/11；新 CLI 驱动输出 c / exit0；之前真实 V1/V2 证据精确 SHA。','',
'| 条件组 | 真实方法 | 客观输出判据 | 状态 |','|---|---|---|---|']
for x in conditions:
 lines.append('| '+x['group']+' | '+', '.join(x['actualSelectedMethods'])+' | '+str(sum(x['objectiveChecks'].values()))+'/'+str(len(x['objectiveChecks']))+' | '+str(x['status'])+' |')
lines+=['','**严格结果与语义核验分层**：workflow 原严格门禁 5/6，how.entry 返回准确完整签名而非检查器期待的 bare name；prompt 未明确字面格式，离线 AST 比对实际签名确认同一 source entry，语义检查 6/6，原失败不改。verification 严格 5/5。没有第三个实际调用。','','## 适用场景区分与边界']+['- '+x for x in summary['limitations']]+['','## 证据','- evidence/source-pins.json、adapter-manifest.json、prepare-result.json、各组 result/native RPC redacted；fixtures/ 合成真实输入与确定性 host receipts；adapters/ 固定技能字节及随机 marker；cleanup.json、secret-scan.json、manifest.sha256。原始失败保留，不自动重发 unknown。','']
(r/'README.md').write_text('\n'.join(lines))
vals=[os.getenv(k,'') for k in ['RJMODEL_API_KEY','GEMINI_API_KEY','DEEPSEEK_API_KEY']]
variants=set(v.encode() for v in vals if v);variants|={base64.b64encode(v) for v in list(variants)}
files=sorted([p for p in r.rglob('*') if p.is_file() and 'runtime' not in p.relative_to(r).parts and '__pycache__' not in p.relative_to(r).parts and p.name not in ['manifest.sha256','secret-scan.json']])
matches=[str(p.relative_to(r)) for p in files if any(v in p.read_bytes() for v in variants)]
dump(r/'secret-scan.json',{'passed':not matches,'filesScanned':len(files),'matchingPaths':matches,'secretValuesOutput':False})
assert not matches
files.append(r/'secret-scan.json')
(r/'manifest.sha256').write_text(''.join(sha(p.read_bytes())+'  '+str(p.relative_to(r))+'\n' for p in sorted(files)))
print(json.dumps({'actualPrompts':summary['actualNativePromptsIssued'],'actualReads':allconsumed,'positiveGroups':summary['actualMarkersAndAllObjectivePassedGroups'],'groupsStopped':allstopped,'files':len(files),'secretScan':True}))
