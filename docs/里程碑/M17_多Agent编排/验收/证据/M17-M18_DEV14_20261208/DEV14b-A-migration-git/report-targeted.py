from pathlib import Path
import hashlib,json,re,platform,collections,datetime
r=Path(__file__).resolve().parent;b=r.parent
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def art(p):return {'path':str(p.relative_to(b)),'sha256':sha(p),'bytes':p.stat().st_size}
def read(p):return json.loads(p.read_text())
prior=b/'DEV14a-targeted';pj=read(prior/'vitest.json')
aold=[]
for suite in pj['testResults']:
 for t in suite['assertionResults']:
  if t['status']!='failed':continue
  title=t['fullName'];git='M14 Git proof checks' in title
  aold.append({'file':str(Path(suite['name']).relative_to(b/'DEV14a-source')),'name':title,'durationMs':t.get('duration'),'failureMessages':t.get('failureMessages',[]),'class':'test-runner timing/environment (no assertion failure; 5784ms vs 5000ms)' if git else 'regression fixture exact migration expected suffix stale; actual 0053 appended','retest':'git-original-default5s' if git else 'migrations-nonmail-exact'})
assert len(aold)==4
runs={}
for name in ('git-original-default5s','migrations-nonmail-exact','migrations-mail-exact','migrations-mail-sqlite-supplement'):
 d=r/name;j=read(d/'result.json');c=read(d/'command.json')
 assert j['stdoutSha256']==sha(d/'output.txt') and j['vitestSha256']==sha(d/'vitest.json') and j['waited']
 j.update({'name':name,'commandEvidence':art(d/'command.json'),'resultEvidence':art(d/'result.json'),'stdoutEvidence':art(d/'output.txt'),'vitestEvidence':art(d/'vitest.json'),'exactTestSource':c['fixtureSha256'],'selectedCounts':dict(collections.Counter(q['status'] for q in j['selected'])),'classification':'sandbox beforeEach local listener EPERM; two bodies not reached' if name=='migrations-mail-exact' else ('supplementary actual SQLite/migration (synthetic inactive historical rows, not exact host tests)' if name=='migrations-mail-sqlite-supplement' else 'exact unchanged original test bounds and assertions')})
 runs[name]=j
assert [len(runs[k]['selected']) for k in runs]==[1,4,2,2]
# Preserve original regression log snapshot without changing or claiming parent job.
reg=b/'DEV13-frozen-regression';raw=(reg/'output.txt').read_bytes();stamp=datetime.datetime.now(datetime.timezone.utc).isoformat()
p=r/'DEV13-broad-parent-log-interim.txt';assert not p.exists();p.write_bytes(raw)
s=re.sub(r'\x1b\[[0-9;]*[mK]','',raw.decode(errors='replace'))
states=collections.Counter(c for l in s.splitlines() if re.fullmatch('[·x-]+',l) for c in l)
full={'scope':'coordinator owns full DEV13-source run, no interruption, not final','status':'RUNNING' if not (reg/'vitest.json').is_file() else 'FINAL_JSON_APPEARED_READ_SEPARATELY','sampleTimeUTC':stamp,'sourceManifestSha256':sha(b/'DEV13-source-manifest.json'),'originalDirectory':str(reg),'parentSessionId':1591,'interimEvidence':art(p),'completedReporterStateCharsOnly':dict(states),'officialTestCountsUnknownUntilJson':True,'note':'dot progress may leave status mixed with stderr lines; no names/cause assigned from dots; current log snapshot is incomplete unless final vitest/exit written.'}
report={'scope':'DEV14b independent exact targeted migration/Git repeat; full DEV13 coordinator run observed only until final summary',
        'environment':{'platform':platform.platform(),'arch':platform.machine(),'noDailyAppExternalNetworkAccountOrSecrets':True,'isolatedHomeTmpCache':True,'onlyPrivateSupplementaryTestAdded':True,'allOwnRunnerWaited':True,'resourceCleanup':art(r/'resource-cleanup.json')},
        'freeze':{'manifest':art(r/'source-manifest.json'),'priorManifest':art(r/'prior-source-manifest.json'),'manifestCheck':art(r/'freeze-check.json'),'postCheck':art(r/'post-source-check.json'),'onlyMigrationFixtureTailDiff':art(r/'only-migration-tail.diff'),'verifiedEntries':290,'productionDelta':0},
        'priorTargeted':{'sourceManifest':art(b/'DEV14a-source-manifest.json'),'selected':223,'passed':219,'failed':4,'stdout':art(prior/'output.txt'),'vitest':art(prior/'vitest.json'),'failures':aold},
        'currentExact':{'selected':7,'pass':5,'environmentBlockedBeforeBody':2,'productAssertionFailures':0,'fourOriginalTargetedFailuresReplayedPass':True,'additionalScheduleMigrationPass':True,'gitOriginalDefaultTimeoutMs':5000,'gitPriorAttemptDurationMs':next(t['durationMs'] for t in aold if 'Git proof' in t['name']),'gitCurrentDurationMs':runs['git-original-default5s']['selected'][0]['durationMs'],'gitNoTimeoutOverride':True,'mailExactBlockedReason':'two beforeEach hook 10000ms timeouts linked to two uncaught listen EPERM 127.0.0.1; actual private loopback listener denied by current sandbox; no test body; no escalation, no circumventing.'},
        'mailSupplement':{'selected':2,'pass':2,'fixture':art(r/'mail-migration-supplement-fixture.ts'),'scope':'actual local SQLite and production runBundledMigrations, explicit synthetic inert rows. 0020 and 0019 fixed expected tags copied from actual exact tests; original mail rows unchanged, no inferred source, exact old provenance preserved/idempotent, FK CHECK and zero execution. No real SMTP/host/native. Original exact 2 still blocked.'},
        'runs':runs,'fullRegressionInterim':full}
out=r/'formal-dev14b-a-targeted-results.json';out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
md=[
 '# DEV14b · 独立旧迁移/Git 回归 A',
 '',
 '## 报告边界（原始记录并存）',
 '- DEV14a 原有 223 项中 219 绿、4 原红；3 原迁移列表预期未含实际新增 0053（fixture），1 原 Git proof 默认 5s超时。',
 '- DEV14b manifest '+report['freeze']['manifest']['sha256']+'，271 overlay+19 approved assets全部核。原5文件唯一差异为8次固定 0053 尾追加；其余原断言/生产未改。全4325冻结源路径与私有源一致，另加1个私有补验测试，不修改公共账/源码。',
 '- 本轮7项 exact：5 PASS，2在私有 SMTP listener EPERM 前置受阻（0产品断言红）；4 原红均原判据通过。另2 SQLite补验 PASS，不替代 mail exact 两项。',
 '',
 '## 原判据逐项',
 '| 证据 | 现状 |',
 '|---|---|',
 '| 原 B064、0050、0046 | exact PASS，实际 SQLite 旧数据、回滚/约束/重复迁移完整断言执行 |',
 '| 原 F38 schedule | exact PASS，正式计划和独立 run receipts across reopen/replay |',
 '| 原 M14 Git proof | exact PASS @3876.252ms，同默认5000ms、单worker，无更改。原满载5784.379ms超时；仅证时限/环境敏感，无产品断言失败 |',
 '| 两原 mail migrations | exact setup BLOCKED; 本地 listen EPERM，beforeEach两次10000ms超时，body未执行 |',
 '| 两独立 SQLite mail supplement | 2/2 PASS，真实 migration list 0019/0020→0053及合成旧冻结行/verifiable provenance/FK CHECK，真实0 send；非原mail integration |',
 '',
 '## 原件'
 ]
for n,j in runs.items():md.append('- '+n+' '+str(j['selectedCounts'])+' · stdout '+j['stdoutSha256']+' · vitest '+j['vitestSha256']+' · exact fixture '+str(j['exactTestSource']))
md += ['','## DEV13 大回归','父 session1591 仅观测中，'+stamp+' 未见最终 vitest.json/exit；当前完整 dot 状态行仅计 '+str(dict(states))+'，不能作为最终数、逐条归因或宣称通过。我未终止或操作父 runner。父 job 终结后另做实际失败分类。','','## 资源','所有本人的子进程 wait 完成，未启动真实 App/外网/账号。短 tmp 已移除，自己 xcrun cache移入私有证据；原日志/配置/SHA/错误保存。当前主机 ps 权限不扩大。']
m=r/'formal-dev14b-a-targeted-results.md';m.write_text('\n'.join(md)+'\n')
print(out,sha(out));print(m,sha(m))
