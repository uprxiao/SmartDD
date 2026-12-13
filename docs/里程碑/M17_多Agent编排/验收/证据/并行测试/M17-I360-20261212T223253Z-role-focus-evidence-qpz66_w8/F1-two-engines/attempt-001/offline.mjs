import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assertPlan, roleKey, sql } from './a007-ui.mjs';
import { selectValue, visibleField } from './a007-adapter.mjs';
import { approvedTarget, asar, checkRelease, main, proveCurrent, qualificationQuery, recordRoot, release, root, sha, source, verifiedManifest, withinRoot } from './qualify-a76.mjs';

const repo='/Users/hx/hx/hxWork/SmartDD';
const records=join(repo,'docs/里程碑/M17_多Agent编排/验收');
const evidence=join(records,'证据');
const audit=Object.fromEntries(Object.entries({
  dev101:'M17-M18_DEV101_20261209/A007-actual-E/independent/independent-postclose.json',
  b011:'并行测试/M18-EIS133-20261211T191100Z-same-template-native/B011/attempt-006/official-independent-member-operations.json',
  ui147:'并行测试/M17-UI147-20261211T234828Z-codex-selection-stop/DEFAULT/attempt-004/result.json',
  e148negative:'并行测试/M17-E148-20261212T001225Z-a007-revoke-reselect/ROLES/attempt-001/result.json',
  e148positive:'并行测试/M17-E148-20261212T001225Z-a007-revoke-reselect/ROLES/attempt-002/result.json',
  e55:'并行测试/M17-E55-20261210T021200Z-opus-current-profile/实际模型连接.json',
  ies15:'并行测试/M17-IES15-20261209T143410Z-provider-work/A005/修复后/closed-work-audit.json',
  a010:'并行测试/M17-IE138-20261211T205906Z-natural-plan-samples/WORK-OVERLAP/attempt-001/old-closed-observer-check.json',
}).map(([name,file])=>{
  const path=join(evidence,file);
  const bytes=readFileSync(path);
  return [name,{path,sha256:sha(bytes),body:JSON.parse(bytes)}];
}));
const old=audit.e148negative.body, priorPositive=audit.e148positive.body, defaultWork=audit.ui147.body;
assert.equal(audit.dev101.body.originalAppNormalExit,true);
assert.equal(audit.dev101.body.localConfigurationUIComplete,true);
assert.equal(audit.b011.body.sameDisplayNameAndConfigurationVerified,true);
assert.equal(audit.b011.body.sameTemplateAndSourceRevisionVerified,true);
assert.equal(defaultWork.workStatus,'delivered');
assert.equal(defaultWork.artifactCount,1);
assert.equal(defaultWork.verifiedDeliveryCount,1);
assert.equal(defaultWork.olderAttemptsSha256Before,defaultWork.olderAttemptsSha256After);
assert.equal(old.build.asarSha256,priorPositive.build.asarSha256);
assert.equal(old.originalRejection.reason,'configuration-drift');
assert.deepEqual(old.originalRejection.counts,{workRuns:0,executionAttempts:0,nodeAdmissions:0});
assert.equal(old.oldCandidate.prepareId,old.originalRejection.prepareId);
assert.equal(old.oldCandidate.requestId,old.originalRejection.originalRequestId);
assert.equal(priorPositive.actualNativeAttempt.driver,'codex-app-server');
assert.equal(priorPositive.newWorkStatus,'delivered');
assert.equal(priorPositive.verifiedDeliveryCount,1);
assert.equal(priorPositive.olderWorkHistoryAfterDeliveryEqual,true);
assert.equal(audit.e55.body.model,'claude-opus-5-5');
assert.equal(audit.e55.body.closedCounts.bot_native_profile_probes,0);
assert.equal(audit.e55.body.closedCounts.bot_work_runs,0);
assert.equal(audit.e55.body.closedCounts.app_secrets,0);
assert.equal(audit.ies15.body.qualified,true);
assert.equal(audit.ies15.body.actualDelivered,true);
assert.equal(audit.a010.body.observed.closedIntervalIntersection.durationMs,38967);
assert.deepEqual(Object.values(audit.a010.body.observed.drivers),['claude-sdk','claude-sdk','claude-sdk']);
const doc=readFileSync(join(records,'测试用例.md'),'utf8');
const contract=doc.split('\n').find(row=>row.startsWith('| M17-A007 '));
const fixture=doc.split('\n').find(row=>row.startsWith('| F1 '));
assert(contract.includes('U/I/E')&&contract.includes('撤去必要候选能力')&&contract.includes('原历史'));
assert(fixture.includes('已证适用的另一执行器')&&fixture.includes('P2 E')&&fixture.includes('普通不绑定 Bot 的 Task O、Q'));
const manifest=checkRelease();
assert.equal(withinRoot(root,join(root,'project-p1')),join(root,'project-p1'));
assert.equal(withinRoot(root,join(root,'project-p2')),join(root,'project-p2'));
for(const outside of [root,repo,release,'/private/tmp/willyou-a007-dual-candidate.fTBH0G0p',join(root,'..','willyou-supplement-package.ms1rdqtf')])
  assert.throws(()=>withinRoot(root,outside));
assert(!existsSync(join(recordRoot,'actual-complete-before-close.json')));
const closed=spawnSync(process.execPath,[join(root,'closed-a007.mjs'),'--closed','f'.repeat(64)],{encoding:'utf8',timeout:4000});
assert.equal(closed.status,1);
assert.match(closed.stderr,/normal-owner-exit.json/);

const first='aaaaaaaa-bbbb-4444-8888-abcdefabcdef', second='aaaaaaaa-bbbb-4444-8888-123456abcdef';
const target={kind:'profile',profileId:first,model:'claude-opus-5-5',effort:'high'};
const req={requestId:second,proofDigest:'1'.repeat(64),state:'verified'};
const row={...req,profileId:target.profileId,model:target.model,effort:target.effort,hostContract:main,driverId:'claude-sdk'};
let fact=row;
const stub={guard(){},inspect(method,selected){assert.equal(method,'botNativeProfile.status');assert.deepEqual(selected,target);return req;},
 dbRead(stmt){assert.equal(stmt,qualificationQuery(second));return [fact];}};
assert.equal((await proveCurrent(stub,'claude',target)).driverId,'claude-sdk');
for(const change of [{driverId:'codex-app-server'},{hostContract:'4'.repeat(64)},{profileId:second},{model:'different'},{proofDigest:'0'.repeat(64)}]){
  fact={...row,...change};
  await assert.rejects(()=>proveCurrent(stub,'claude',target));
}
for(const wrong of [{...target,model:'gemini-4-neon'},{...target,effort:'medium'},{...target,additional:'do not accept undocumented configuration'}])
  assert.throws(()=>approvedTarget('claude',wrong));
const node={itemId:'author-note'};
const access={workspace:'private-work-documents',mode:'enforced-read-only',policyRef:'willyou-host-private-documents-v1',paths:[]};
const ids={A:'synthetic-a',B:'synthetic-b',C:'synthetic-c',D:'synthetic-d'};
const plan={entries:[{kind:'task',id:node.itemId,roleKey,ownerInstanceId:ids.C,selection:{kind:'explicit',reason:'accurate explicit choice'},access,
 outputs:[{key:'note',template:{kind:'generic',version:1}}],validation:[{criterionIds:['AC1'],documentCheck:{kind:'section-text',outputKey:'note',section:'result',match:'contains',text:'A007_SCOPE_EXPLICIT'}}]},
 {kind:'task',id:'independent-review',ownerInstanceId:ids.D,dependsOn:[node],access}],checks:[{binding:{kind:'member-review',authorInstanceId:ids.C},
 target:{node,outputKey:'note'},reviewer:{itemId:'independent-review'},dimensions:['技术','业务']}]};
assert.equal(assertPlan(plan,'explicit',ids).candidate,'C');
for(const mutate of [p=>{p.entries[0].ownerInstanceId=ids.A;},p=>{p.entries[0].selection={kind:'default'};},p=>{p.entries[1].ownerInstanceId=ids.B;},
 p=>{p.entries[0].access={...access,paths:[{path:'README.md',operation:'read'}]};},p=>{p.checks[0].dimensions.pop();},p=>{p.entries[0].validation[0].documentCheck.text='wrong';}]) {
  const wrong=structuredClone(plan);mutate(wrong);assert.throws(()=>assertPlan(wrong,'explicit',ids));
}
const migrations=JSON.parse(readFileSync(join(source,'drizzle/meta/_journal.json'))).entries;
const statements=[qualificationQuery(first),...Object.values(sql).map(fn=>fn(first))];
const schema=migrations.map(x=>readFileSync(join(source,'drizzle',x.tag+'.sql'),'utf8')).join('\n');
execFileSync('/usr/bin/sqlite3',['-bail',':memory:'],{input:schema+'\n'+statements.join(';\n')+';\n',timeout:5000});
const rendererFile=relative=>readFileSync(join(source,'src/renderer/features/bots',relative),'utf8');
const ui=[['work-group.tsx',['新建 Work','保存需求草稿','确认此需求版本','由负责人准备计划','运行启动预检','确认启动','本次成员 ']],
 ['project-bots.tsx',['打开团队群','停用','工作规则']],['native-profile-probe.tsx',['原生执行资格','验证原生能力','确认实际调用并验证','查询原验证回执']],
 ['rules.tsx',['默认候选 ','保存规则新版本']],['config-editor.tsx',['本机 Agent / Profile']],['model-target-fields.tsx',['目标模型','目标推理档位']]];
for(const [file,terms] of ui) for(const term of terms) assert(rendererFile(file).includes(term),file+' '+term);
const {expression}=await import('./static/geometry.mjs');
new Function('return '+expression(selectValue,'.wy-bot-fields select','本机 Agent / Profile'));
new Function('return '+expression(visibleField,'[aria-label="目标模型"]'));
const note={caseId:'M17-A007',round:'I360',reference:'A76',asar,main,manifestSha256:verifiedManifest,nativeSmoke:manifest.checks,
 predicateSha256:sha(contract),fixtureContractSha256:sha(fixture),archived:Object.fromEntries(Object.entries(audit).map(([label,{path,sha256}])=>[label,{path,sha256}])),
 checks:{frozenMigrations:migrations.length,readonlyQueries:statements.length,dynamicCDPExpressionsCompiled:2,productUiTerms:ui.reduce((n,[,t])=>n+t.length,0),olderOrEscapedPathsRejected:5,
  invalidCurrentRoleReceiptsRejected:5,invalidProfileTargetsRejected:3,planMutationsRejected:6,absenceOfNormalCloseRejected:true},
 currentDualVerified:false,formalCasePassed:false,actualAppStarted:false,networkUsed:false,existingBusinessDatabaseOpened:false};
console.log(JSON.stringify(note,null,2));
