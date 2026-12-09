import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { businessFixture } from '../a32-recheck/business/harness.mjs';
import { createSameTree, fixture } from './protocol.mjs';

const observed=JSON.parse(readFileSync(new URL('./observed-protocol.json',import.meta.url),'utf8'));
const tools=[{name:'wy_targets'},{name:'wy_delegate',parameters:{properties:{profileRevision:{type:'string'}}}},
  {type:'namespace',name:observed.spawnCall.namespace,tools:[{name:observed.spawnCall.name}]},
  {name:businessFixture.tool},{name:observed.goalCompleteCall.name,parameters:{properties:{status:{type:'string',enum:['complete']}}}}];
const user=text=>({role:'user',content:[{type:'input_text',text}]});
const request=(input,model=fixture.models.parent)=>({input,model,tools});
const actualGoal=JSON.parse(JSON.stringify(observed.goalActive).replaceAll('A25 verify goal completion is explicit',fixture.objective));
const receipt=(callId,value)=>({type:'function_call_output',call_id:callId,output:JSON.stringify(value)});

test('uses observed spawn/goal receipts and preserves separate foreground, native and hosted gates',async t=>{
  const run=createSameTree('isolated-child-profile');
  t.after(()=>run.close());
  const s=run.state;
  assert.equal((await run.next(request([user(fixture.warmup)]))).type,'warmup');
  s.startRequested=true;
  let action=await run.next(request(actualGoal));
  assert.equal(action.type,'wy_targets');
  action=await run.next(request([receipt(action.call.callId,{targets:[{profileId:'isolated-child-profile',trustedRead:true,
    revision:'a'.repeat(64),available:true}]})]));
  assert.equal(action.type,'wy_delegate');
  assert.equal(action.call.args.profileRevision,'a'.repeat(64));
  assert.equal(action.call.args.access,'read');
  action=await run.next(request([receipt(action.call.callId,{childTaskId:'host-child-fixture-id'})]));
  assert.equal(action.type,'spawn_agent');
  assert.equal(action.call.tool.namespace,observed.spawnCall.namespace);
  assert.equal(action.call.args.fork_context,JSON.parse(observed.spawnCall.arguments).fork_context);
  let nativeDone=false, hostedDone=false, parentDone=false;
  const native=run.next(request([user(fixture.background)])).then(v=>{nativeDone=true;return v;});
  const hosted=run.next(request([user(fixture.child)],fixture.models.child)).then(v=>{hostedDone=true;return v;});
  assert(s.nativeHeld&&s.childHeld);
  action=await run.next(request([{...observed.spawnResult,call_id:s.spawnCall}]));
  assert.equal(s.nativeSpawn.agent_id,JSON.parse(observed.spawnResult.output).agent_id);
  assert.equal(action.type,businessFixture.tool);
  const parent=run.next(request([receipt(action.call.callId,observed.businessWaiting)])).then(v=>{parentDone=true;return v;});
  assert(!parentDone&&!nativeDone&&!hostedDone);
  s.parentGate.release();
  assert.equal((await parent).answer,fixture.rootFinished);
  assert(parentDone&&!nativeDone&&!hostedDone);
  s.nativeGate.release();
  assert.equal((await native).answer,fixture.nativeFinished);
  assert(parentDone&&nativeDone&&!hostedDone);
  s.childGate.release();
  assert.equal((await hosted).answer,fixture.childFinished);
  assert.equal((await run.next(request([user('宿主业务结果通知 时间线真实形状')]))).type,'host-notification');
  assert.equal((await run.next(request([user('宿主子任务结果通知 时间线真实形状')]))).type,'host-notification');
  await assert.rejects(()=>run.next(request(actualGoal)),/unexpected Codex request/);
  s.resumeRequested=true;
  action=await run.next(request(actualGoal));
  assert.deepEqual(action.call.args,JSON.parse(observed.goalCompleteCall.arguments));
  assert.equal(action.type,'update_goal');
  await assert.rejects(()=>run.next(request([observed.goalCompleteReceipt])),/exact reply/);
  const sameNativeReceipt=JSON.parse(observed.goalCompleteReceipt.output);
  sameNativeReceipt.goal.objective=fixture.objective;
  assert.equal((await run.next(request([receipt(action.call.callId,sameNativeReceipt)]))).answer,fixture.goalFinished);
  assert.equal(s.goalReceipt.goal.status,'complete');
});

test('refuses a turn without actual goal context and a native child before spawn',async t=>{
  const run=createSameTree('isolated-child-profile');t.after(()=>run.close());
  run.state.startRequested=true;
  await assert.rejects(()=>run.next(request([user(fixture.warmup)])),/actual goal must be present/);
  await assert.rejects(()=>run.next(request([user(fixture.background)])),/before spawn_agent/);
});
