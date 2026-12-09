from pathlib import Path
import json,hashlib,os,re,collections,platform
r2=Path(__file__).resolve().parent;root=r2.parent;r1=root/'DEV13-A-fifo-narrow';dev12=root/'DEV12-A-verify'
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
mf1=r1/'narrow-manifest.json';mf2=r2/'narrow-2-manifest.json'
assert sha(mf1)==sha(root/'DEV13-fifo-narrow/manifest.json')=='89ec90b877bb22da3a538bb2f734cdc990a07812170bbfe26e1b37eb7dfe04cd'
assert sha(mf2)==sha(root/'DEV13-fifo-narrow-2/manifest.json')=='1aef66708c7757973ccee1851edf617fc6273830404fdc5c7764baba4ba3aa32'
rows1=json.loads(mf1.read_text());rows2=json.loads(mf2.read_text())
assert len(rows1)==7 and len(rows2)==2
assert all(sha(root/'DEV13-fifo-narrow'/row['path'])==row['sha256'] for row in rows1)
assert all(sha(root/'DEV13-fifo-narrow-2'/row['path'])==row['sha256'] for row in rows2)
assert all(sha(r1/'source'/row['path'])==row['sha256'] for row in rows1[:6])
effective={row['path']:row['sha256'] for row in [*rows1[:6],*rows2]}
assert all(sha(r2/'source'/p)==sig for p,sig in effective.items())
index=rows1[6]['path'];assert sha(r1/'source'/index)==sha(r2/'source'/index)==sha(dev12/'source'/index)!=rows1[6]['sha256']
def entries(base):
 result={}
 for d,dirs,files in os.walk(base,followlinks=False):
  for n in [*dirs,*files]:
   p=Path(d)/n;key=str(p.relative_to(base))
   if p.is_symlink():result[key]={'symlink':os.readlink(p)}
   elif p.is_file():result[key]={'sha256':sha(p)}
 return result
def differences(a,b):
 return {p:{'prior':a.get(p),'after':b.get(p)} for p in sorted(set(a)|set(b)) if a.get(p)!=b.get(p)}
a=entries(dev12/'source');b=entries(r1/'source');c=entries(r2/'source');diff1=differences(a,b);diff2=differences(b,c)
testpath='src/main/core/bots/plan-service.test.ts'
legacyPaths=['src/main/core/bots/legacy-dev12-admission.fixture.ts','src/main/core/bots/legacy-dev12-group-conversation.fixture.ts']
assert set(diff1)=={row['path'] for row in rows1[:6]}|{testpath}|set(legacyPaths),diff1
assert set(diff2)=={row['path'] for row in rows2}|{testpath},diff2
legacy={}
for p,original in zip(legacyPaths,['src/main/core/bots/admission-service.ts','src/main/core/bots/group-conversation.ts']):
 stamp=sha(root/'DEV12-source'/original);assert sha(r1/'source'/p)==sha(r2/'source'/p)==stamp
 legacy[p]={'oldFrozenOriginal':str(root/'DEV12-source'/original),'sha256':stamp,'privateFixtureOnly':True}
runcases={
 'narrow1':(r1,{
  'original-same-ms-replay':('original-dev12-group-same-ms-fixture.ts','PASS_DEV12_ORIGINAL_SAME_MS'),
  'additional-fifo':('additional-fifo-fixture.ts','MIXED_7PASS_1FIXTURE_AUTOMATIC_PUMP'),
  'same-group-diagnostic':('same-group-diagnostic-fixture.ts','FAIL_FIXTURE_DIAGNOSTIC_ORIGINAL_OPEN_FAILED'),
  'same-group-fixed':('same-group-fixed-fixture.ts','PASS_SAME_GROUP_ORIGINAL_ASSERTIONS_FIXTURE_ONLY'),
  'missing-shared-order':('missing-shared-order-fixture.ts','FAIL_PRODUCT_MISSING_ORDER_PARTIAL_PHYSICAL_QUEUE'),
  'legacy-migration':('migration-fixture.ts','FAIL_FIXTURE_SQL_NONEXISTENT_SEQUENCE'),
  'legacy-migration-fixed':('migration-fixed-fixture.ts','PASS_REAL_0052_TO_0053_MIGRATION_AND_REOPEN'),
 }),
 'narrow2':(r2,{
  'original-missing-shared-replay':('missing-shared-order-fixture.ts','PASS_NARROW1_ORIGINAL_TWO_PRODUCT_RED_SAME_ASSERTIONS'),
  'original-same-ms-replay':('original-dev12-group-same-ms-fixture.ts','PASS_DEV12_ORIGINAL_SAME_MS_UNCHANGED'),
  'fifo-peek-regression':('narrow2-peek-fixture.ts','PASS_RELATED_8_FIFO_REGRESSION_AND_4_NEW_PRODUCTION_PEEK'),
 })
}
runInfo={};extracts={}
for version,(dir,datas) in runcases.items():
 runInfo[version]={};extracts[version]={}
 for name,(fixture,kind) in datas.items():
  d=dir/name;cmd=json.loads((d/'command.json').read_text());res=json.loads((d/'result.json').read_text())
  assert cmd['fixtureSha256']=={testpath:sha(dir/fixture)},(version,name,cmd['fixtureSha256'],fixture)
  assert res['waited'] and not res['timeout']
  assert res['stdoutSha256']==sha(d/'output.txt') and res['vitestSha256']==sha(d/'vitest.json')
  evidence={fname:{'path':str(d/fname),'sha256':sha(d/fname)} for fname in ['command.json','result.json','output.txt','vitest.json']}
  runInfo[version][name]={'classification':kind,'result':res,'fixture':{'path':str(dir/fixture),'sha256':sha(dir/fixture)},'evidence':evidence,'tmpRemnants':[str(x.relative_to(d/'tmp')) for x in sorted((d/'tmp').iterdir())]}
  output=(d/'output.txt').read_text()
  markers=re.findall(r'(DEV(?:12|13)-[a-z0-9-]+) (\{.*\})$',output,flags=re.M)
  if markers:
   ex=collections.defaultdict(list)
   for marker,record in markers:ex[marker].append(json.loads(record))
   extracts[version][name]=dict(ex)
# Original two DEV12 product red artifacts remained intact.
oldResult=json.loads((dev12/'group-same-ms/result.json').read_text())
assert oldResult['counts']['numFailedTests']==2 and sha(dev12/'group-same-ms/output.txt')==oldResult['stdoutSha256']=='d26d79e81fabd010fd940b42b4f4fe49c5b00a87ab0b3af35b23cb28948ca1dd'
assert sha(dev12/'group-same-ms-fixture.ts')==sha(r1/'original-dev12-group-same-ms-fixture.ts')==sha(r2/'original-dev12-group-same-ms-fixture.ts')=='e6e0e54771972b4f034beff769efd38e7405eb601b3e0f43ce01baa2ddc56fe1'
assert sha(r1/'missing-shared-order-fixture.ts')==sha(r2/'missing-shared-order-fixture.ts')=='7d5fd4444a066c361b57ab0c9b09a508a87f2ab4983c2f5a753cf93302029b0b'
def stat(version):
 runs=runInfo[version];seen={}
 for run,entry in runs.items():
  for case in entry['result']['selected']:seen[case['title']]={'status':case['status'],'run':run}
 return {'runnerGroups':len(runs),'selectedAttempts':sum(len(x['result']['selected']) for x in runs.values()),'rawPass':sum(x['result']['counts']['numPassedTests'] for x in runs.values()),'rawFail':sum(x['result']['counts']['numFailedTests'] for x in runs.values()),'distinct':len(seen),'distinctLatestPass':sum(v['status']=='passed' for v in seen.values()),'distinctLatestFail':sum(v['status']=='failed' for v in seen.values())}
assert stat('narrow1')=={'runnerGroups':7,'selectedAttempts':16,'rawPass':11,'rawFail':5,'distinct':13,'distinctLatestPass':11,'distinctLatestFail':2}
assert stat('narrow2')=={'runnerGroups':3,'selectedAttempts':16,'rawPass':16,'rawFail':0,'distinct':16,'distinctLatestPass':16,'distinctLatestFail':0}
integrity={'narrow1ManifestSha256':sha(mf1),'narrow2ManifestSha256':sha(mf2),'narrow1All7SourceEntriesVerified':True,'narrow1AppliedExactly6ProductionFiles':rows1[:6],'indexIntentionallyNotOverlaidOrLoaded':{'manifestEntry':rows1[6],'inPrivateActualSha256':sha(r2/'source'/index),'sameOriginalDEV12':True},'narrow2AppliedExactly2ProductionFiles':rows2,'effectiveProductionFilesAllHashesVerified':effective,
 'entriesCount':{'dev12PrivateBase':len(a),'narrow1':len(b),'narrow2':len(c)},'dev12PrivateToNarrow1':diff1,'narrow1ToNarrow2':diff2,'legacyFixtureSourceCopies':legacy,
 'allRunFixtureHashesMatched':True,'originalDev12AndNarrow1ExactRedFixturesPreserved':True,'sharedNodeModulesLinkNotTraversedOrWritten':c.get('node_modules')}
(r2/'source-post-check.json').write_text(json.dumps(integrity,ensure_ascii=False,indent=2)+'\n')
(r2/'actual-record-extracts.json').write_text(json.dumps(extracts,ensure_ascii=False,indent=2)+'\n')
def c17(id):
 lines=[x for x in (r2/'M17-A2.0-contract.md').read_text().splitlines() if x.startswith('| M17-'+id+' ')];assert len(lines)==1;return lines[0]
def c18(id):
 m=re.search(r'^#### M18-'+id+r' · .*?$(.*?)(?=^#{1,4} |\Z)',(r2/'M18-B-contract.md').read_text(),flags=re.S|re.M);assert m;return m.group(0).strip()
def case(id,steps,missing,evidence,originalRed=None):
 return {'id':('M17-' if id.startswith('A') else 'M18-')+id,'exactOriginalContract':c17(id) if id.startswith('A') else c18(id),'status':'PARTIAL_LOCAL_U_I','wholeCasePass':False,'actualStepsAndAssertions':steps,'notProvedOrBlocked':missing,'evidenceRuns':evidence,'originalLocalRedDisposition':originalRed}
fixed='DEV12 original same-ms two product red assertions and narrow1 missing-order two product red assertions use exact original hashes; narrow2 pass 2+2.'
native='真实供应商、模型档位、独立 OS 原生进程、实际 ACL/物理 drain 未执行；受控资格、本地真实 M14 SQLite/DirectoryQueue，不冒充 E/S。'
E='本次未运行打包 App，E 真实页面和用户操作未执行。'
cases=[
 case('A048',['正常真实 Work/普通群单稳定成员共槽；两个原同ms顺序，后来者先申请 actual false（前版 true），较早者 true。','时间回拨双方向，原sequence而非 created_at；同群同carrier同毫秒序位与幂等，旧成员 across 3 Work 及未来显示修订，顺序 [1,2,3,4]。','缺序时同员两lane不能领，无预算/真实物理队列，并且其他同共享根合法成员可领。'],[native,E,'实际活动峰值、完整真实成员模型/配置及 S 仍欠。'],['narrow1/original-same-ms-replay','narrow2/original-same-ms-replay','narrow2/original-missing-shared-replay','narrow2/fifo-peek-regression'],fixed),
 case('A050',['实际 production M14 shared-write 同根先后队列，ready-order peek 不登记；较早资源候选实际 claim 才建队列，actual release 后较晚领。','另独立普通实际 DirectoryQueue owner active 令较早 Work unready，不误抢、不注册资源；受控无冲突的 group 可领，普通实际队列 release 后旧 Work 领。'],[native,E,'真实 O 物理进程、等价路径及完整 S 组合未验。'],['narrow2/fifo-peek-regression','narrow2/original-missing-shared-replay']),
 case('A054',['两 lane 及同 Work lane 的真实 FIFO、较早 ready 和 unready 分开。真实 M14 原终态/实际队列安全 release 后成员槽才准下一候选；旧稳定成员不同显示 revision 不重置序。','同ms/clock rollback不造成晚者越序，也未为较先等待成员登记物理队列；旧真实业务 FAIL/rework 见 DEV12 独立原结果，本轮未重做整个链。'],[native,E,'F3 完整实际 A/B/另一W及原模型返工未验。'],['narrow2/fifo-peek-regression','narrow2/original-same-ms-replay'],fixed),
 case('A055',['缺共同序位时 actual same member blocked，原两红的 shared-write partial queue 泄露修复；他成员同根现在真实 claim true。重复 probe 不进入 actual DirectoryQueue 或预算，先候选 ready→后候选阻塞，前候选不 ready→合法另一 lane 领取。'],[native,'实际原生 pre-run 失败/物理无作用和全部预算样例/S 未重新验证。'],['narrow2/original-missing-shared-replay','narrow2/fifo-peek-regression'],fixed),
 case('A060',['真实共同顺序在 SQLite 持久保存；真实 0052→53 迁移实际原队列/Task/turn/事件行保留，旧同键重放及新序追加可核，原时钟回拨顺序不变。'],[native,'本轮仅数据库 reopen/迁移与原键，不等于真实宿主崩溃恢复、物理 owner 或已发 unknown 重测。'],['narrow1/legacy-migration-fixed']),
 case('B041',['与A048同一真实稳定成员共享队列：旧 Work/普通群，原 same-ms两向 repaired，全序和同群同carrier确认；旧成员不同显示 revision 不另计槽。两种缺序局部阻塞、他实际共享根成员正常领取。'],[native,E,'真实 UI/多成员实际活动/工作列表未验。'],['narrow2/original-same-ms-replay','narrow2/original-missing-shared-replay','narrow2/fifo-peek-regression'],fixed),
 case('B042',['同实际稳定成员一槽，早序/物理资源probe只读，释放先任务才准后者；两跨lane shared queue 顺序正确，不就绪旧候选不占他成员或其他lane。'],[native,E,'正式 A/B 待审/返工与取消 W3 的 UI/真实模型全流程未重做。'],['narrow2/fifo-peek-regression']),
 case('B063',['实际真实 0052 私有 SQLite（使用 exact DEV12 group/admission）3旧 Work+2旧 group；迁移事务 commit-failure rollback 原账/新表/trigger全回滚；迁移0053只1，旧数据聚合 hash 一致、FK clean，5 historical-migration rows 保持每lane原序，旧时间 tie不冒作新真实序。','实际原键重复不追加，新跨 lane acceptance 两行实际 source actual-accepted 后附；真实重新连接 scan/迁移[] 幂等、原序相同。'],[native,E,'旧正式应用/旧客户端完整保护、用户实际旧库备份、真实 App 重开未验；历史跨lane同ms精确先后只有迁移标识，不宣称能恢复不可证的真实先后。'],['narrow1/legacy-migration-fixed']),
]
result={
 'sourceIntegrity':{'path':str(r2/'source-post-check.json'),'sha256':sha(r2/'source-post-check.json')},
 'actualRecords':{'path':str(r2/'actual-record-extracts.json'),'sha256':sha(r2/'actual-record-extracts.json')},
 'baseline':{'DEV12FormalReport':str(dev12/'formal-dev12-a-results.json'),'DEV12FormalReportSha256':sha(dev12/'formal-dev12-a-results.json'),'DEV12OriginalSameMsRed':str(dev12/'group-same-ms/result.json'),'DEV12OriginalSameMsRedSha256':sha(dev12/'group-same-ms/result.json'),'narrow1':{'root':str(r1),'manifest':sha(mf1)},'narrow2':{'root':str(r2),'manifest':sha(mf2)}},
 'summary':{'narrow1':stat('narrow1'),'narrow2':stat('narrow2'),'narrow1ProductRedDistinct':2,'narrow1FixtureRedRunsRetained':3,'narrow2NewProductRed':0,'finalDistinctLocalPassTestsAcrossNarrow2AndUnchangedMigration':17,'newWholeFormalPass':0,'completeFormalPassRateNotCounted':True},
 'issues':[
  {'id':'DEV12-GROUP-FIFO-SAME-MS','formalIDs':['M17-A048','M18-B041'],'originalFixtureSha256':sha(r2/'original-dev12-group-same-ms-fixture.ts'),'originalSource':'DEV12 original group and Work strict created_at <?', 'oldResult':'2 real red','new':'narrow1 2/2 and narrow2 2/2 original same exact predicate, now persisted shared order by actual accepted SQLite trigger; later false, earlier true.'},
  {'id':'DEV13-NARROW1-MISSING-ORDER-LEAK-PHYSICAL-QUEUE','formalIDs':['M17-A048','M17-A055','M18-B041','M18-B042'],'originalFixtureSha256':sha(r2/'missing-shared-order-fixture.ts'),'oldResult':'2 genuine product red after missing group or Work shared order on local private DB; original ready() called resource.inspect first and registered actual queued write order, another valid same-directory member blocked by queue.', 'new':'narrow2 same exact 2/2 PASS with missing sequence member queued, no partial Queue, different stable member same physical root true; production peek probes are read-only plus earlier physically ready semantics exact.'},
 ],
 'fixtureCorrections':[
 {'runs':['narrow1/additional-fifo','narrow1/same-group-diagnostic','narrow1/same-group-fixed'],'cause':'AgentTaskService fixture 未挂受管 ownership。实测诊断第二原 group turn 原 accepted 被普通 automatic pump 标 failed/OPEN_FAILED（测试刻意无 real provider）；原 first completed/released、序位一致。只在 fixture 挂已有 DEV12 已证 managed guard 防自动误派，并复用同 carrier 的 controlled original binding，原同群断言绿；窄2相同断言再次绿。'},
 {'runs':['narrow1/legacy-migration','narrow1/legacy-migration-fixed'],'cause':'fixture 读取 legacy bot_group_messages ORDER BY 不存在 sequence，实际表及 production list 使用 rowid。只修取证 SQL 排序为 rowid，实际旧库迁移判据不变；保留原红。'},
 ],
 'runs':runInfo,'formalCases':cases,
 'environment':{'system':platform.system(),'arch':platform.machine(),'isolatedPrivateHomeCacheTmp':True,'actualExternalProviderOrDailyApp':False,'actualNativeACLProof':False,'actualAppEorSystemS':False},
 'resourceRelease':{'allChildProcessesWaitedExited':True,'noTimeoutOrForcedExit':True,'allPrivateSQLiteClosed':True,'allGroupSubscriptionsClosed':True,'fixtureNativeInstancesSyntheticOnly':True,'privateTestRootsCleanedByAfterEach':True,'noGlobalProcessesOrDailyDataTouched':True,'inactiveEvidenceDirectoriesRetained':True}
}
(r2/'formal-dev13-a-fifo-results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
lines=['# DEV13 A · 两次窄冻结独立 FIFO 验收与原红复验','',
'## 结论',
'窄1 来源 manifest '+sha(mf1)+'，7 entries 校核仅叠加前6（按协调者指示不加载 index/App装配）；窄2 manifest '+sha(mf2)+'，实际再叠加2生产文件。',
'**窄2 16/16 本地 U/I 绿、零新红；窄1 不受窄2 DDL影响的实际旧库迁移另1/1绿。** 本轮 formal 仍无新增完整PASS（真实 native/ACL/E/S未验）。窄1原 DEV12 两红先绿，随后独立发现在缺共同序位时共享物理队列遗漏两真红；窄2 完全相同输入/断言修复。窄1 3 次夹具红（2同群自动误发、1取证 column）原样保留。',
'',
'## 两个真实产品缺陷的原样复验',
'- DEV12 同毫秒 group→Work / Work→group 原两红，fixture SHA '+sha(r2/'original-dev12-group-same-ms-fixture.ts')+'；窄1 & 窄2各2/2。晚者先申请实际 false，较早者 true；旧红仍保留。',
'- 窄1 同成员 group/work 任一共序位缺失，因 ready→inspect 先产生实际 shared-write partial queue，其他合法成员同根误阻。两原红 fixture SHA '+sha(r2/'missing-shared-order-fixture.ts')+'；窄2 2/2（同员原状态 queued/no resource，他成员同根真实领取）。窄1原红证不修改。',
'',
'## 新增／相关定向实际证据',
'- 窄2 12/12：同一 hidden carrier 两问同一毫秒，完整前问原 release 后只后问领取，同原 key不增序；时间回拨两控方向都按原接受 sequence；旧同稳定成员同/新显示版 3 Work及group 顺序1,2,3,4；缺 group/work sequence只该成员。原 R33 同槽与较早 unready 两回归；新增生产 M14 只读 peek 四例（同根俩Work、跨lane双向、不就绪物理 ordinary owner）。所有排队probe 不注册实际队列/预算，实际 claim 才登记。无实际ACL。',
'- 窄1 真实0052旧库→0053：两原生产副本（hash逐字等于 DEV12）建立3 Work+2群原队列（原release、未领取、时钟回拨及同时间）；实际 migration failure transaction 回滚保旧账；新0053保全部旧 rows/digest，5历史标记/同 lane 顺序，原 tie 不假作可逆真实；新行 actual-accepted 序追加，原键重复无新增，两次实际SQLite新连接迁移[]、FK clean。',
'- 夹具红：诊断 second group 实际被测试的普通自动pump 标 OPEN_FAILED；在测试挂受管 guard 及保留同载体 controlled binding后同原判据绿；迁移首跑仅SQL读取不存在 group_messages.sequence，按真实 rowid 修取证，原判据未改。保留所有失败栈。',
'',
'## 原合同相关层',
'所有本组测试只覆盖实际本地 U/I 事务/主机和数据；受控 native/drain/ACL，不使用真实供应商或日常实例。完整 formal 未通过。']
for item in cases:
 lines+=['','### '+item['id']+' · PARTIAL_LOCAL_U_I',*[('- '+x) for x in item['actualStepsAndAssertions']],'- 未证：'+'；'.join(item['notProvedOrBlocked']),'- 证据运行：'+', '.join(item['evidenceRuns'])]
lines+=['','## 原运行','| 窄版/组 | 选中 | raw绿/红 | SHA-256 stdout |','|---|---:|---:|---|']
for v,rr in runInfo.items():
 for n,entry in rr.items():
  x=entry['result'];lines.append('| '+v+'/'+n+' | '+str(len(x['selected']))+' | '+str(x['counts']['numPassedTests'])+'/'+str(x['counts']['numFailedTests'])+' | '+x['stdoutSha256']+' |')
lines+=['','- formal-dev13-a-fifo-results.json：原逐合同、原失败/复验、每组测试源、原运行JSON/日志哈希。','- source-post-check.json：'+sha(r2/'source-post-check.json')+'，两冻结全部项及私有 source diff 精确核对；private test-only module copies 两旧文件原hash相同。','- actual-record-extracts.json：'+sha(r2/'actual-record-extracts.json')+'。','- 全部独占 runner ChildProcess 已退出、SQLite/group订阅/fixture原根关清，无超时/强制结束；不访问真实App、模型/账号、外网、公共源码/账或其他进程。本组任务完成、资源释放。']
(r2/'formal-dev13-a-fifo-results.md').write_text('\n'.join(lines)+'\n')
print(json.dumps(result['summary'],ensure_ascii=False,indent=2))
for n in ['source-post-check.json','actual-record-extracts.json','formal-dev13-a-fifo-results.json','formal-dev13-a-fifo-results.md']:
 print(sha(r2/n),n)
