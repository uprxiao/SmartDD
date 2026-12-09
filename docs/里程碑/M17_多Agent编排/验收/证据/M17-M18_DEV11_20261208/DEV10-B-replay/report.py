from pathlib import Path
import json,re,hashlib
r=Path(__file__).resolve().parent;e=r/'evidence';src=r/'source';pre=json.loads((e/'preflight.json').read_text())
def digest(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def ref(p):
 p=Path(p);return {'path':str(p),'sha256':digest(p)}
m=json.loads((e/'source-manifest.json').read_text())
assert digest(e/'source-manifest.json')==pre['manifestSha256']=='11c76ff8d040b683a76fdc780da870f2183dfd654543b978e88aae2679500251'
assert all(digest(src/x['path'])==x['sha256'] for k in ('overlay','approvedAssets') for x in m[k])
assert all(digest(p)==h for p,h in pre['originalEvidenceHashes'].items())
assert all(digest(s['oldPath'])==s['oldSha256'] and digest(s['replayPath'])==s['replaySha256'] for s in pre['originalSources'])
doc=Path('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M18_Bots数字员工/验收/测试用例.md');assert digest(doc)=='505f0e5a95e8c3010c90f2f0c31d52fc68a270e01fde23eaa604783f5b9bb671'
d=doc.read_text();cases=[]
for id,status,actual,missing,st,ev in json.loads((r/'report-rows.json').read_text()):
 section=d.split('#### M18-'+id+' · ',1)[1].split('\n#### ',1)[0].split('- **实际：**',1)[0]
 layers=re.search(r'\*\*验收层级／旧用例：\*\* ([^；]+)',section)[1]
 steps=[ln for ln in section.splitlines() if re.match(r'^\d+\. ',ln)]
 criteria=re.search(r'- \*\*可判预期：\*\* (.+)',section)[1]
 old=[{'path':p,'sha256':h} for p,h in pre['originalEvidenceHashes'].items() if id in Path(p).name]
 if id=='B058' or id=='B073':old=[{'path':p,'sha256':h} for p,h in pre['originalEvidenceHashes'].items() if 'B058-B073-omitted' in p]
 cases.append({'id':id,'title':section.splitlines()[0],'requiredLayers':layers,'originalSteps':steps,'originalCriteria':criteria,'actual':actual,'state':status,'remaining':missing,'formalComplete':False,'oldEvidence':old,'actualEvidence':[ref(e/n) for n in ev],'runResults':[ref(e/k/'result.json') for k in st]})
runs=[]
for p in sorted(e.glob('*/result.json')):
 q=json.loads(p.read_text());assert q['waited'] and not q['timeout']
 runs.append({'group':p.parent.name,'exitCode':q['exit'],'counts':q['counts'],'result':ref(p),'rawStdout':ref(p.parent/'output.txt'),'vitest':ref(p.parent/'vitest.json'),'command':ref(p.parent/'command.json')})
totals={key:sum(s['counts'][key] for s in runs) for key in ('numTotalTests','numPassedTests','numFailedTests','numPendingTests','numTodoTests')}
assert totals['numTotalTests']==24 and totals['numPassedTests']==21 and totals['numFailedTests']==3
assert not list(e.glob('*/tmp/wy-*'))
report={'sourceManifest':ref(e/'source-manifest.json'),'contract':ref(doc),'preflight':ref(e/'preflight.json'),'scope':'Independent DEV10 replay of seven original red formal IDs, only U/I old criterion and additional actual local link/service/plan. No public source/account/App/network/model/system actions. Native evidence and browser route receipt are explicit synthetic.',
 'originalSourcesPreserved':pre['originalSources'],'originalEvidenceHashes':pre['originalEvidenceHashes'],'allRuns':runs,'countsIncludingOneOldStoreAssertion':totals,'driverOnlyFailure':1,'actualNewRegressionAssertions':2,'uniqueNewRootCause':'botDocumentLinks md.parse(markdown) without env caused normal bracket/handoff parser TypeError and renderer empty','formalComplete':0,
 'relatedRegressionCoverage':[
  {'ids':['B032','B036'],'actual':'actual same tree and private native file roots 2/2, old drawer business flow via new dedicated public group drawer 1/1','runs':[ref(e/'original-files/result.json'),ref(e/'layout-store-adapter/result.json')]},
  {'ids':['B057','B067','B075','B076','B077','B078'],'actual':'original official structure 4/4 and actual quality chain/FIFO/ordinary bug OFF/ON/strict proof 5/5 (synthetic native/Git proof, no real work execution)','runs':[ref(e/'original-plans/result.json'),ref(e/'original-quality/result.json')]}
 ],'notRetestedIntentionally':['B071','B080: coordinated DEV11'], 'allPrivateSourceHashes':[ref(p) for p in src.glob('src/**/*formal-b*.ts*') if p.is_file()],
 'resourceRelease':{'all10RunnersWaited':True,'processTimeouts':0,'temporaryFixtureDirectoriesRemaining':0,'note':'all direct runner handles wait/exit observed; local service closes owner+watcher/broker and group no-driver runs, afterEach DB closed; no global process escalation or other agent process touched'},
 'cases':cases}
(e/'DEV10-B-replay-coverage.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
md=['# DEV10 执行者B正式原红定向复验','', '完全相同冻结 manifest SHA '+pre['manifestSha256']+'（256+19路径全验），14个DEV09原证据及12个原测试/fixture哈希保留。10批24个运行断言：21绿、3红、0跳过；1次旧私有store断言随生产明确重构适配后绿，2个新parser断言红来自同一实际根因。完整正式通过0。','','| ID / 层级 | 真实现况 | 剩余 |','|---|---|---|']
for c in cases:md.append(f'| {c["id"]} · {c["requiredLayers"]} | **{c["state"]}**；{c["actual"]} | {c["remaining"]} |')
md+=['','- B057/B067/B075/B076/B077/B078 对应完整正确官种链及各负例、OFF/ON/strict全部真实旧断言绿；B032/036原文件及布局复验绿。','- 保留 B039 完整操作无法通过和最小正常Markdown parser红。未修本冻结源或更换原业务预期。','- B071/B080由协调者在DEV11另行定向复验。','- 所有10批均退出，无runner超时，临时私有fixture目录0，真实本地broker释放，未触实际App/model/账户/网络；全部证据路径、原始执行源、旧/新SHA见同目录JSON。']
(e/'DEV10-B-replay-coverage.md').write_text('\n'.join(md)+'\n')
print(ref(e/'DEV10-B-replay-coverage.json'))
print(ref(e/'DEV10-B-replay-coverage.md'))
