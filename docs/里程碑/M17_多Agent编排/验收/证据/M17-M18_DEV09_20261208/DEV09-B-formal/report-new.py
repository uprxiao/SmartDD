from pathlib import Path
import json,hashlib,re
r=Path(__file__).resolve().parent;e=r/'evidence';src=r/'source';pre=json.loads((e/'preflight.json').read_text())
def digest(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def ref(p):
 p=Path(p);return {'path':str(p),'sha256':digest(p)}
manifest=json.loads((e/'source-manifest.json').read_text())
assert digest(e/'source-manifest.json')==pre['sha256']
assert all(digest(src/x['path'])==x['sha256'] for k in ('overlay','approvedAssets') for x in manifest[k])
old=Path(pre['previous']);assert all(digest(old/n)==h for n,h in pre['previousEvidenceHashes'].items())
doc=Path('/Users/liubu/hx/4.uprxiao/SmartDD/docs/里程碑/M18_Bots数字员工/验收/测试用例.md')
assert digest(doc)=='505f0e5a95e8c3010c90f2f0c31d52fc68a270e01fde23eaa604783f5b9bb671'
text=doc.read_text();baseline=json.loads((e/'baseline/vitest.json').read_text())
def ref_tests(prefixes):
 result=[]
 for f in baseline['testResults']:
  p=Path(f['name'])
  for a in f['assertionResults']:
   if any(a['title'].startswith(pre) for pre in prefixes):
    assert a['status']=='passed'
    result.append({'title':a['title'],'status':'passed','testSource':ref(p),'rawResult':ref(e/'baseline/vitest.json'),'boundary':'same frozen source actual test, not formal E or whole-case P'})
 return result
outcases=[]
for id,status,actual,pending,st,ev,prefix in json.loads((r/'report-rows.json').read_text()):
 section=text.split('#### M18-'+id+' · ',1)[1].split('\n#### ',1)[0].split('- **实际：**',1)[0]
 layers=re.search(r'\*\*验收层级／旧用例：\*\* ([^；]+)',section)[1]
 criteria=re.search(r'- \*\*可判预期：\*\* (.+)',section)[1]
 steps=[ln for ln in section.splitlines() if re.match(r'^\d+\. ',ln)]
 outcases.append({'id':id,'title':section.splitlines()[0],'requiredLayers':layers,'reviewedOriginalSteps':steps,'originalObservableCriteria':criteria,'actual':actual,'executedStatus':status,'remaining':pending,'formalComplete':False,'newEvidence':[ref(e/k) for k in ev],'runs':[ref(e/k/'result.json') for k in st],'sameFrozenBaselineAssertions':ref_tests(prefix)})
runs=[]
for p in sorted(e.glob('*/result.json')):
 q=json.loads(p.read_text());assert q['waited'] and not q['timeout']
 runs.append({'group':p.parent.name,'exitCode':q['exit'],'counts':q['counts'],'result':ref(p),'rawStdout':ref(p.parent/'output.txt'),'vitest':ref(p.parent/'vitest.json'),'command':ref(p.parent/'command.json')})
totals={key:sum(s['counts'][key] for s in runs) for key in ('numTotalTests','numPassedTests','numFailedTests','numPendingTests','numTodoTests')}
assert totals['numTotalTests']==104 and totals['numPassedTests']==95 and totals['numFailedTests']==9
assert not list(e.glob('*/tmp/wy-*'))
test_sources=[ref(p) for p in src.glob('src/**/*formal-b*.ts*') if p.is_file()]
report={'sourceManifest':ref(e/'source-manifest.json'),'contract':ref(doc),'retargetedSevenIds':ref(e/'DEV09-B-retest-coverage.json'),
 'scope':'独立 B 组仅正式 B031–046 U/I可执行部分，7个定向复验另账；不改生产或公共账，不接日常App/真实账户/外部模型/对外网络。所有 native/ACL/provider authority 输入为明确合成，FileService broker只读本组私有普通资料，实际App/System均未执行。',
 'allRuns':runs,'runCountsIncludingDriverAttempts':totals,'initialDriverOnlyFailures':5,'actualBusinessFailures':4,'businessFailuresIds':['B031','B033','B035','B039'],'formalComplete':0,'sourceManifestVerifiedPaths':245,'approvedAssetsVerified':19,
 'resourceRelease':{'all9RunnersWaited':True,'timeouts':0,'temporaryFixtureDirectoriesRemaining':0,'processVisibility':'ps rejected by sandbox; no escalation; all started runner PIDs waited (exit observed); test afterEach closes databases and temporary fixtures; no real App/provider/PTY/network service touched'},'executedPrivateFixtureSources':test_sources,'cases':outcases}
(e/'B031-B046-coverage.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
md=['# DEV09 执行者 B · B031–B046 逐正式ID执行结果','','**本组不计整条正式通过**。冻结 manifest SHA-256 '+pre['sha256']+'；合同SHA为 '+digest(doc)+'。9批原始执行累计 104 个测试运行（95绿、9红，0跳过；5为首次私有驱动前置/选择器失败，均保留并仅定向修复夹具后复验），最终各独立断言95绿/4确认业务红；原7项复验单独9/9，基础回归69/69。无真实App、系统、外部网络和真实模型。','','| ID / 层 | 本层状态、实际判据 | 缺口／其他层 |','|---|---|---|']
for c in outcases: md.append(f'| {c["id"]} · {c["requiredLayers"]} | **{c["executedStatus"]}**；{c["actual"]} | {c["remaining"]} |')
md+=['','## 原红保留与资源','- B031 收起群标题栏缺最大化/还原；B033 确认稿文件链接没有可操作入口；B035草案本地链接纯文本且 project-only browser owner 未证（明确阻塞/功能缺口）；B039四轮失败实际DB已执行故障而群未显示原因。','- 驱动红：new-layout 原两文件测试未建私有 recovery root；new-quality 原两Link测试遗漏建队模板/目录参数，另一误选重复heading。只修各私有夹具，原断言保持在 layout-file-driver-fix 与 quality-ui-driver-fix；真正红均未改或盲重跑。','- 9批所有 runner exit 已收取，无超时。独立临时 fixture 目录0；数据库afterEach关闭，未启动日常 App、PTY、模型或网络服务。ps全局进程检查被默认 sandbox拒绝，未扩大权限；不声称能观测其他进程。','- 每ID正式原步骤/可判预期、证据哈希、原始stdout/测试源hash/结果，以及同冻结基线相关 test title均在 B031-B046-coverage.json；仅协调者归公共权威账。']
(e/'B031-B046-coverage.md').write_text('\n'.join(md)+'\n')
for n in ('B031-B046-coverage.json','B031-B046-coverage.md'): print(ref(e/n))
