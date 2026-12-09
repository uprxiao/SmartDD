import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import * as T from '../driver/target.mjs';
import * as f from '../driver/fixture-spec.mjs';
import {createPolicy,actualCalls,phaseCaps,stageSequence,totalCap} from './policy.mjs';
const A=join(T.REPO,'docs/里程碑/M17_多Agent编排/验收/证据/M17-M18_DEV100_20261209/A005-actual-E/e3-navigation-red');
const read=p=>readFileSync(p,'utf8'),sha=v=>createHash('sha256').update(v).digest('hex');
const old=read(join(A,'relay/policy.mjs')),cur=read(join(T.ROOT,'relay/policy.mjs'));
assert.equal(cur,old.replaceAll('dev99','dev100').replaceAll('DEV99','DEV100'),'Only exact release/root version prefixes may change in policy.');
const r=read(join(A,'evidence/relay-actual-system-preflight.json')),prior=JSON.parse(r);assert.equal(prior.allPassed,true);assert.equal(prior.checks.length,12);assert(prior.checks.every(c=>c.passed===true));assert.equal(prior.oldRequestReplayed,false);assert.equal(prior.remoteCalls,0);assert.equal(prior.normalizedSHA,'5c0dce6d97d1e5434f80c567f1d54fae6809ba547a339f8686f9fc268787ab44');assert(cur.includes(prior.normalizedSHA));
const toolFile='src/main/core/bots/host-tools.ts',oldTool=read(join(T.R,'DEV99-source',toolFile)),newTool=read(join(T.F,toolFile)),names=x=>[...x.matchAll(/tool\('(wy_work_[a-z_]+)'/g)].map(m=>m[1]),catalog=names(newTool);
assert.deepEqual(catalog,names(oldTool));assert.equal(catalog.length,25);assert.deepEqual(f.limitsByPhase,phaseCaps);assert.deepEqual(f.phaseOrder,stageSequence);assert.equal(f.totalLimit,totalCap);
const priorFixture=read(join(A,'driver/fixture-spec.mjs')),newFixture=read(join(T.D,'fixture-spec.mjs')),suffix=T.ROOT.split('.').at(-1);
assert.equal(newFixture,priorFixture.replaceAll('DEV99','DEV100').replaceAll('c04T9F',suffix).replaceAll('c04t9f',suffix.toLowerCase()));
const ow=`${T.ROOT}/userData/bot-native-probes/probe-Ab12Cd/work`;
const p=createPolicy({root:T.ROOT,fixture:f,workCatalog:catalog,systemPathVerifier:(cwd,stage)=>cwd===ow&&stage==='qualification'});
const prefix='mcp__wy_0123456789abcdef__';assert(!actualCalls['work-execution'].includes('wy_work_prepare_reattempt'));
assert.equal(p.permitsNew('work-execution',prefix+'wy_work_prepare_reattempt'),false);
assert.equal(p.permitsNew('work-execution',prefix+'wy_work_propose_handoff'),false);
assert.equal(p.permitsNew('work-execution',prefix+'wy_work_submit_plan'),false);
assert.throws(()=>createPolicy({root:'/private/tmp/willyou-a005-dev99-E.OLDTest',fixture:f,workCatalog:catalog}),/bad-synthetic-scope/);
// No old native session is read. This is deliberately NOT a reconstructed
// positive native template: synthetic wrong text must remain a rejection.
const block={role:'system',output_config:{effort:'high'},content:[{type:'text',text:'Only a newly authored harmless nonmatching example for '+ow,cache_control:{type:'ephemeral'}}]};
const base={model:f.model,stream:true,output_config:{effort:'high'},system:[{type:'text',text:'wy_work_context independent synthetic inventory reviewer WY-NATIVE-local-only'}],messages:[block,{role:'user',content:'new harmless local fixture only'}],tools:actualCalls.qualification.map(name=>({name,input_schema:{type:'object',properties:{}}}))};
const cases=[];function check(label,body){const a=p.checkRequest('qualification','/v1/messages',body);assert.equal(a.ok,false,label);cases.push({label,passed:true,code:a.code});}
check('same shape + exact new synthetic cwd + nonobserved text still rejected',base);
check('wrong effort still rejected',{...base,messages:[{...block,output_config:{effort:'low'}},base.messages[1]]});
check('extra block remains rejected',{...base,messages:[{...block,content:[...block.content,{type:'text',text:'synthetic extra'}]},base.messages[1]]});
check('wrong cache remains rejected',{...base,messages:[{...block,content:[{...block.content[0],cache_control:{type:'different'}}]},base.messages[1]]});
const report={schema:1,scope:'Pure offline exact release relocation and continuity. Original actual E2 request body is NOT reopened or reconstructed; earlier archive E3 12-check exact witness remains the positive shape evidence, not a new live request.',sourcePolicySHA:sha(old),newPolicySHA:sha(cur),policyChangesOnlyVersionPrefixes:true,originalActualSystemReplayReceiptSHA:sha(r),originalActualSystemReplayChecks:prior.checks.length,originalObservedNormalizedSHA:prior.normalizedSHA,nativeSystemPredicateUnchanged:true,realNativeCliSHA:T.SHAS.native,toolNamesSame:true,toolCount:catalog.length,oldHostToolsSHA:sha(oldTool),newHostToolsSHA:sha(newTool),unchangedLimits:phaseCaps,totalCap,noSupplementNewEffect:true,noHandoffNewEffect:true,noFormalNewPlanEffect:true,originalE3RootRejectedWithoutAccess:true,newNegativeCases:cases,actualAppStarted:false,listenerStarted:false,remoteCalls:0,oldRootRead:false,rawNativeRead:false};
writeFileSync(join(T.E,'relay-continuity-preflight.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});console.log('Exact relocated policy + witnessed prior 12-shape continuity +',cases.length,'new benign negatives passed.');
