import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync,symlinkSync,existsSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {verifyPackage,cliString,approvedCli,verifyEmptyUserData,ownPrivate,root,pins,projectFromTag,physicalProject,validateLiveSpec,verifyProfilePair} from './guards.mjs';
import {snapshotQueries} from './snapshot.mjs';
import {verifyParts,normalizeToolOutput} from './tool-proof.mjs';
import {assertActualPlan} from './plan-contract.mjs';
import {model,roles,labels,finalWait} from './scenario.mjs';
const paths=verifyPackage();
const control=join(root,'offline-controls');
if(!existsSync(control))mkdirSync(control,{mode:0o700});
const u=join(control,'empty-userdata');
if(!existsSync(u))mkdirSync(u,{mode:0o700});
verifyEmptyUserData(u);
const link=join(control,'fake-package-link');
if(!existsSync(link))symlinkSync(paths.app,link);
assert.throws(()=>ownPrivate(link));
assert.throws(()=>verifyPackage('/private/tmp/willyou-parent-delivery-build.7jq79w9_'));
assert.throws(()=>projectFromTag('../willyou-independent-release-qa.muw944x6/a045-f4-project-preflight'));
assert.throws(()=>projectFromTag('preflight'));
assert.throws(()=>cliString(approvedCli+'/codex-state'));
assert.throws(()=>cliString('/private/tmp/willyou-verified-release-plan.yw7hdwh0/home'));
const spec={version:1,manifestSha256:pins.manifest,projectTag:'throwaway-control',cliHome:approvedCli,
  independent:{kind:'claude',profileDisplayName:'I324 explicit isolated profile',model:'offline-fixture',effort:'high',readyWindowMs:90000}};
validateLiveSpec(spec);
assert.throws(()=>validateLiveSpec({...spec,independent:null}));
assert.throws(()=>validateLiveSpec({...spec,manifestSha256:'0'.repeat(64)}));
assert.throws(()=>validateLiveSpec({...spec,independent:{...spec.independent,key:'fixture forbidden field'}}));
const rec=()=>({state:'verified',requestId:randomUUID(),proofDigest:'1'.repeat(64)});
const c={kind:'codex',source:'login',target:{profileId:randomUUID()},reader:rec(),writer:rec()};
const d={kind:'claude',source:'provider',target:{profileId:randomUUID()},reader:rec()};
assert(verifyProfilePair(c,d));
assert.throws(()=>verifyProfilePair(c,{...d,kind:'codex'}));
assert.throws(()=>verifyProfilePair(c,{...d,reader:{...d.reader,state:'unknown'}}));
assert.throws(()=>verifyProfilePair(c,{...d,source:'login'}));
assert.throws(()=>verifyProfilePair(c,{...d,target:{profileId:c.target.profileId}}));

const state=physicalProject(projectFromTag('observer-offline'));
assert.equal(state.status.split('\n').length,3);
const fixture={...Object.fromEntries(Object.keys(roles).map(k=>[k,randomUUID()])),coverageRule:randomUUID(),finalRule:randomUUID(),
 coverageKey:randomUUID(),finalKey:randomUUID(),requirement:randomUUID(),reqDigest:'a'.repeat(64)};
const projectId=randomUUID(),teamId=randomUUID();
const candidate=model(fixture);
const team={id:teamId,projectId,state:'active',leadInstanceId:fixture.L,ruleRevision:{id:randomUUID(),rules:candidate.teamRules},
  members:Object.keys(roles).map(key=>({id:fixture[key],state:'active',revision:{id:randomUUID(),config:{roleKeys:[roles[key]],name:labels[key]},
    review:key==='A'?{kind:'required',reviewerInstanceId:fixture.B}:key==='I'?{kind:'required',reviewerInstanceId:fixture.B2}:{kind:'none'}}}))};
assert.deepEqual(team.ruleRevision.rules.rules[1].checks[0].waitForKinds,finalWait);
const context={team,projectId,teamId},requirement={requirement:{id:fixture.requirement,digest:fixture.reqDigest}};
assert.equal(assertActualPlan(candidate.plan,context,requirement).checks,4);
const deficient=structuredClone(candidate.plan);
deficient.entries.find(e=>e.id==='qa-final').dependsOn=deficient.entries.find(e=>e.id==='qa-final').dependsOn.filter(e=>e.itemId!=='review-release');
assert.throws(()=>assertActualPlan(deficient,context,requirement),/original independent prerequisite/);
const unsafe=structuredClone(candidate.plan);
unsafe.entries.find(e=>e.id==='author').access.paths.push({path:'qa-final.mjs',operation:'write'});
assert.throws(()=>assertActualPlan(unsafe,context,requirement));
const half=structuredClone(candidate.plan);
half.checks.find(c=>c.reviewer.itemId==='qa-final').dimensions=['final-first'];
assert.throws(()=>assertActualPlan(half,context,requirement));

const tool={name:'wy_internal/wy_work_request_delivery',task_id:randomUUID(),turn_id:randomUUID(),run_id:randomUUID(),item_id:randomUUID(),created_at:'2026-12-12T21:10:00Z',terminal_state:'completed'};
const readMeta=normalizeToolOutput(tool,{input:{clientRequestId:'original',summary:'extra'},output:{content:[{type:'text',text:JSON.stringify({receiptId:randomUUID(),state:'awaiting-original-drain'})}]}},'8'.repeat(64));
assert(readMeta.receiptId&&!readMeta.actualToolError);
const rejected=normalizeToolOutput(tool,{input:{clientRequestId:'early',summary:'fixture'},output:{content:[{type:'text',text:'当前必要成果或复核/验收未完，不得交付'}]}},'9'.repeat(64));
assert(!rejected.receiptId&&rejected.actualToolError);
const p={ref:'result-fixture',bytes:4,digest:'b'.repeat(64)},part={partDigest:p.digest,totalBytes:4};
assert.equal(verifyParts([{...part,offset:2,bytes:2,nextOffset:null},{...part,offset:0,bytes:2,nextOffset:2}],p).bytes,4);
assert.throws(()=>verifyParts([{...part,offset:2,bytes:2,nextOffset:null}],p));

const db=new DatabaseSync(':memory:');
const drizzle=join(paths.source,'drizzle');
const journal=JSON.parse(readFileSync(join(drizzle,'meta/_journal.json'),'utf8'));
for(const {tag} of journal.entries)db.exec(readFileSync(join(drizzle,tag+'.sql'),'utf8'));
const prepared=[];
for(const [key,sql] of Object.entries(snapshotQueries)){
  const statement=db.prepare(sql);
  if(sql.includes('?'))statement.all(randomUUID());
  else statement.all();
  prepared.push(key);
}

console.log(JSON.stringify({version:'I324 offline controls',actualAppStarted:false,stateReadOutsideFixture:false,openedPorts:false,
  migratedRealA75Schema:journal.entries.length,prepared,dirtyFixture:state.status,guardsRefused:['older A74','symlink','out-of-root','approved profile subdir',
    'old test profile root','missing second','different package SHA','credential-shaped descriptor field','same engine','unknown verification',
    'login-only other profile','same profile','QA prior missing','extra write','one QA dimension','skipped first result page']},null,2));
