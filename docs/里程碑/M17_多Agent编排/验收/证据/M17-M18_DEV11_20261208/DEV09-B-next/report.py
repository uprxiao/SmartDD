from pathlib import Path
import json,hashlib,re
r=Path(__file__).resolve().parent;e=r/'evidence';src=r/'source';pre=json.loads((e/'preflight.json').read_text())
def digest(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def ref(p):
 p=Path(p);return {'path':str(p),'sha256':digest(p)}
manifest=json.loads((e/'source-manifest.json').read_text())
assert digest(e/'source-manifest.json')==pre['sameManifestSha']=='4eeb7417f706609cc114ca895e749b1bdd46c6b9391f5e7ebc802f254e39cae2'
assert all(digest(src/x['path'])==x['sha256'] for k in ('overlay','approvedAssets') for x in manifest[k])
assert all(digest(Path(p))==h for p,h in pre['priorSameFrozenReports'].items())
doc=Path('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M18_Bots数字员工/验收/测试用例.md')
assert digest(doc)==pre['contractSha']=='505f0e5a95e8c3010c90f2f0c31d52fc68a270e01fde23eaa604783f5b9bb671'
text=doc.read_text()
prior=Path(pre['previousTestsReadOnlyRoot'])/'evidence'
baselines=[e/'baseline-bots/vitest.json',e/'baseline-compatible/vitest.json',prior/'baseline/vitest.json']
testResults={p:json.loads(p.read_text()) for p in baselines}
def baseline_refs(prefixes):
 result=[]
 for path,obj in testResults.items():
  for f in obj['testResults']:
   for a in f['assertionResults']:
    if any(a['title'].startswith(x) for x in prefixes):
     assert a['status']=='passed'
     result.append({'title':a['title'],'status':'passed','testSource':ref(Path(f['name'])),'rawResult':ref(path),'boundary':'same frozen source actual test, not formal E or a full-case pass'})
 return result
rows=json.loads((r/'report-rows.json').read_text())
expected=['B'+str(i).zfill(3) for i in range(54,81) if i not in (59,66)]
assert [row[0] for row in rows]==expected and len(rows)==25
cases=[]
for id,status,actual,pending,st,ev,prefix in rows:
 section=text.split('#### M18-'+id+' · ',1)[1].split('\n#### ',1)[0].split('- **实际：**',1)[0]
 lm=re.search(r'\*\*(?:验收层级／旧用例|验收层级|层级／前置)：\*\* ([^；]+)',section);assert lm
 criteria=re.search(r'- \*\*可判预期：\*\* (.+)',section)[1]
 steps=[ln for ln in section.splitlines() if re.match(r'^\d+\. ',ln)]
 case={'id':id,'title':section.splitlines()[0],'requiredLayers':lm[1],'reviewedOriginalSteps':steps,'originalObservableCriteria':criteria,
  'actual':actual,'executedStatus':status,'remaining':pending,'formalComplete':False,'newEvidence':[ref(e/n) for n in ev],
  'runs':[ref(e/k/'result.json') for k in st],'sameFrozenBaselineAssertions':baseline_refs(prefix)}
 if id=='B072':case['relatedSameFrozenPriorRed']=[ref(prior/'B033-confirmation-link-ui-observation.json'),ref(prior/'B034-B038-exact-changed-retention.json')]
 if id=='B056':case['relatedSameFrozenPrior']=[ref(prior/'B041-B042-exact-stable-slots-fifo-cancel.json')]
 cases.append(case)
runs=[]
for p in sorted(e.glob('*/result.json')):
 q=json.loads(p.read_text());assert q['waited'] and not q['timeout']
 runs.append({'group':p.parent.name,'exitCode':q['exit'],'counts':q['counts'],'result':ref(p),'rawStdout':ref(p.parent/'output.txt'),'vitest':ref(p.parent/'vitest.json'),'command':ref(p.parent/'command.json')})
totals={key:sum(s['counts'][key] for s in runs) for key in ('numTotalTests','numPassedTests','numFailedTests','numPendingTests','numTodoTests')}
assert totals['numTotalTests']==235 and totals['numPassedTests']==227 and totals['numFailedTests']==8
assert not list(e.glob('*/tmp/wy-*'))
test_sources=[ref(p) for p in src.glob('src/**/*formal-b*.ts*') if p.is_file()]
result={'sourceManifest':ref(e/'source-manifest.json'),'contract':ref(doc),'preflight':ref(e/'preflight.json'),'scope':'B054–065及B067–080有正式合同的25 ID，只U/I可自主部分，未执行B059（保留号）或重复B066。无真实App／provider／网络／系统输入／真实账户／真实native进程，native/Git/质量观察明确合成Authority；实际SQLite、文件、生产服务及renderer属所标注事实。',
 'allRuns':runs,'runCountsIncludingDriverAttempts':totals,'initialDriverOnlyFailures':4,'actualBusinessFailuresAssertions':4,'affectedPrimaryIds':['B058','B069','B071','B073','B080'],
 'knownRelatedRedIds':['B072 (same DEV09 B033 link)','B075 (same gate failures)'],'formalComplete':0,'sourceManifestVerifiedPaths':245,'approvedAssetsVerified':19,'skippedFormalNumbers':{'B059':'保留号无用例','B066':'协调者已有正式验收不重复计'},
 'resourceRelease':{'all15RunnersWaited':True,'timeoutsAtRunnerProcessLevel':0,'temporaryFixtureDirectoriesRemaining':0,'boundary':'所有 started runner wait/exit 已收取，test afterEach数据库及private wy-* fixture cleanup；无实际外网/App/PTY/model; 全局ps此前同sandbox已被拒，未扩大权限。'},
 'executedPrivateFixtureSources':test_sources,'cases':cases}
(e/'B054-B080-coverage.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
md=['# DEV09 执行者 B · B054–065 / B067–080 逐正式ID覆盖','',
 '**仅自主U/I、完整正式通过0。** 同冻结 manifest SHA '+pre['sameManifestSha']+'（245+19路径全验），合同SHA '+pre['contractSha']+'；B059保留无合同、B066不重复。15批原始235测试运行：227绿、8红、0跳（4夹具/超时失败单独保留，定向修夹具后原断言绿；4实际业务红，5受影响主ID）。基线208/208，定向同冻结业务判据并非整条通过。','','| ID /层 | 层级实测 | 缺项与边界 |','|---|---|---|']
for c in cases:md.append(f'| {c["id"]} · {c["requiredLayers"]} | **{c["executedStatus"]}**；{c["actual"]} | {c["remaining"]} |')
md+=['','## 确证业务红（原结果已保存）','- B058/B073：新功能计划没有任何QA cases及产品覆盖，仍 validated。','- B069：设计当前FAIL，复核报告自身PASS，下游仅引用报告，错误接受prepared implementation（未实际派发）。','- B071/B080：实际host原current/input-read/before-effect receipts未呈现。','- B080：原结果unknown不可consume，但任务详情没有原结果待核状态；非零退出与自述已准确显示。','- B072同版既知B033确认稿链接红；B075依赖上述门禁问题，不重复增加业务断言数。','','初次夹具红：roles status返回无id而错误read参数；upgrade frozen soul实际contentRef非string；official-plans两组合夹具多次安装官方完整包在5s默认单测timeout，已到记录点证据保留（15.5s/5.45s），仅该两用例同断言明确30s有界复验；全保留，未改共享代码及规则。','全部15批wait/exit原回执，无runner超时，无临时wy-* fixture目录遗留。实际测试源/manifest/合同/原日志/raw vitest/证据hash与每ID原步骤见 B054-B080-coverage.json；所有E/S/真实模型留待协调者，不改公共账。']
(e/'B054-B080-coverage.md').write_text('\n'.join(md)+'\n')
print(ref(e/'B054-B080-coverage.json'))
print(ref(e/'B054-B080-coverage.md'))
