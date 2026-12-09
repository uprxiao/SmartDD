import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { claudeReply, createWorkflow, files, fixtureCommands, latestUserText, marker, models, nativeBackgroundNotice } from './protocol.mjs';

function fixture(t){
  const dir=dirname(fileURLToPath(import.meta.url));
  const owned=realpathSync(mkdtempSync(join(dir,'preflight-')));
  t.after(()=>rmSync(owned,{recursive:true,force:true}));
  const root=realpathSync(mkdtempSync(join(owned,'runtime-')));
  const cwd=join(root,'plain','common');mkdirSync(cwd,{recursive:true,mode:0o700});
  return cwd;
}
const kinds=['codex','claude'];
const toolNames=['wy_targets','wy_delegate','exec_command','Bash'];
const schema={properties:{profileRevision:{type:'string'},cmd:{type:'string'}}};
const response=(kind,model,content,previous)=>{
  if(kind==='claude'){
    const tools=toolNames.map(name=>({name:name.startsWith('wy_')?'mcp__willyou__'+name:name,input_schema:schema}));
    const user=previous?{type:'tool_result',tool_use_id:previous.callId,content:[{type:'text',text:content}]}:{type:'text',text:content};
    return {tools,model,messages:[{role:'user',content:[user]}]};
  }
  const tools=toolNames.map(name=>({name,parameters:schema}));
  const input=previous?[{type:'function_call_output',call_id:previous.callId,output:content}]:[{type:'message',role:'user',content}];
  return {tools,model,input};
};
test('real private shell strings write parent and child markers only in guarded cwd and return actual read bytes',t=>{
  const cwd=fixture(t),cmd=fixtureCommands(cwd);
  const run=script=>execFileSync('/bin/sh',['-c',script],{env:{PATH:'/usr/bin:/bin'},encoding:'utf8',timeout:4000});
  writeFileSync(join(cwd,files.foregroundRelease),'fixture');
  assert(run(cmd.parent).includes(marker('parent_wrote')));
  assert.equal(readFileSync(join(cwd,files.parent),'utf8'),marker('parent_bytes')+'\n');
  assert(run(cmd.child).includes(marker('parent_bytes')));
  assert.equal(readFileSync(join(cwd,files.child),'utf8'),marker('child_bytes')+'\n');
  assert(run(cmd.resume).includes(marker('child_bytes')));
  writeFileSync(join(cwd,files.backgroundRelease),'fixture');
  run(cmd.background);
  assert.equal(readFileSync(join(cwd,files.backgroundDone),'utf8'),marker('background_done')+'\n');
  assert.throws(()=>fixtureCommands('/tmp/made-up'));
});
for(const parentKind of kinds)test(parentKind+' real-format tools, side-specific receipts, parent drain and new turn read',async t=>{
  const cwd=fixture(t),childKind=parentKind==='codex'?'claude':'codex';
  const background=parentKind==='claude';
  const profiles={claude:'f-claude',codex:'f-codex'};
  const flow=createWorkflow({cwd,parentKind,childKind,profiles,background});t.after(()=>flow.close());
  let step=await flow.next(parentKind,response(parentKind,models[parentKind].parent,marker('start')));
  assert.equal(step.name,'wy_targets');
  const parent=(content,prior)=>flow.next(parentKind,response(parentKind,models[parentKind].parent,content,prior));
  const child=(content,prior)=>flow.next(childKind,response(childKind,models[childKind].writer,content,prior));
  const revision='a'.repeat(64),targets={targets:[{profileId:profiles[childKind],revision,available:true}]};
  step=await parent(JSON.stringify(targets),step.call);
  assert.equal(step.call.args.profileRevision,revision);assert.equal(step.call.args.workspaceMode,'shared');
  const receipt=(id)=>JSON.stringify({state:'queued',workspaceMode:'shared',childTaskId:id});
  step=await parent(receipt('actual-child-id'),step.call);
  assert.equal(step.call.args.model,models[childKind].cancel);
  const held=parent(receipt('different-cancel-id'),step.call);
  assert(flow.s.parentHeld);
  flow.s.parentGate.release();
  step=await held;
  assert.equal(step.name,parentKind==='claude'?'Bash':'exec_command');
  step=await parent(cwd+' '+marker('parent_wrote'),step.call);
  if(background){assert.equal(step.call.args.run_in_background,true);step=await parent('Background task output file',step.call);}
  assert.equal(step.answer,marker('parent_foreground_done'));
  step=await child(marker('writer'));
  const childHeld=child([cwd,marker('parent_bytes'),marker('child_wrote')].join(' '),step.call);
  assert(flow.s.childHeld);flow.s.childGate.release();
  assert.equal((await childHeld).answer,marker('child_done'));
  const res=await parent(marker('resume'));
  assert.equal(res.name,parentKind==='claude'?'Bash':'exec_command');
  assert.equal((await parent([cwd,marker('child_bytes'),marker('parent_read')].join(' '),res.call)).answer,marker('parent_resume_done'));
  const uncaught=await flow.next(childKind,response(childKind,models[childKind].cancel,'control case'));
  assert(!uncaught.call);
  assert(flow.s.unexpectedCanceledArrival);
});
test('Claude tool result binds exact tool-use ID and propagates native failure',()=>{
  const ret=(id,val,error=false)=>({type:'tool_result',tool_use_id:id,is_error:error,content:val});
  const messages=[{content:[ret('different','wrong'),ret('one',[{type:'text',text:'correct'}])]}];
  assert.equal(claudeReply({messages},'one'),'correct');
  assert.throws(()=>claudeReply({messages},'missing'));
  assert.throws(()=>claudeReply({messages:[{content:[ret('one','tool failed',true)]}]},'one'),/rejected/);
});


test('074 actual SDK task-notification is recognized only on the matching native tool and current user envelope',()=>{
  const excerpt=new URL('../../evidence-15be1a81e-a32-initial/attempt-074/native-background-event-excerpt.jsonl',import.meta.url);
  const rows=readFileSync(excerpt,'utf8').trim().split('\n').map(line=>JSON.parse(line));
  const notification=rows.find(row=>row.type==='api-request-blob'&&row.message?.content?.includes('[SYSTEM NOTIFICATION - NOT USER INPUT]'));
  const toolUseId='toolu_ef4e62405823458d80b9bf8c066968f4';
  const body={messages:[notification.message]};
  assert.deepEqual(nativeBackgroundNotice(latestUserText('claude',body),toolUseId),{
    status:'completed',taskId:'bw0sz7g41',toolUseId,
  });
  assert.equal(nativeBackgroundNotice(latestUserText('claude',body),'toolu_unrelated'),null);
  body.messages.push({role:'user',content:[{type:'text',text:marker('resume')}]});
  assert.equal(latestUserText('claude',body),marker('resume'));
  assert.equal(nativeBackgroundNotice(latestUserText('claude',body),toolUseId),null);
});

test('business axis sends a real-shaped no-connection tool request, then gates later delegation on approval',async t=>{
  const cwd=fixture(t),profiles={claude:'f-claude',codex:'f-codex'};
  const {businessFixture}=await import('./business/harness.mjs');
  const f=createWorkflow({cwd,parentKind:'claude',childKind:'codex',profiles,business:businessFixture});
  t.after(()=>f.close());
  const call=(text,previous)=>{
    const req=response('claude',models.claude.parent,text,previous);
    req.tools.push({name:'mcp__private__'+businessFixture.tool,input_schema:{type:'object'}});
    return f.next('claude',req);
  };
  const write=await call(marker('start'));
  assert.equal(write.name,businessFixture.tool);
  assert.deepEqual(write.call.args,{marker:businessFixture.marker});
  const pending=call(JSON.stringify({status:'awaiting_user'}),write.call);
  assert.equal(f.s.businessReceipt.status,'awaiting_user');
  f.s.businessGate.release();
  const list=await pending;
  assert.equal(list.name,'wy_targets');
  const actualTarget={profileId:profiles.codex,available:true,revision:'c'.repeat(64)};
  const delegate=await call(JSON.stringify({targets:[actualTarget]}),list.call);
  assert.equal(delegate.call.args.profileRevision,actualTarget.revision);
  const cancel=await call(JSON.stringify({state:'queued',workspaceMode:'shared',childTaskId:'isolated-child'}),delegate.call);
  assert.equal(cancel.call.args.model,models.codex.cancel);
  const delayed=call(JSON.stringify({state:'queued',workspaceMode:'shared',childTaskId:'separate-canceled-child'}),cancel.call);
  assert(f.s.parentHeld);
  f.s.parentGate.release();
  const nativeWrite=await delayed;
  assert.equal(nativeWrite.name,'Bash');
  const finished=await call(cwd+' '+marker('parent_wrote'),nativeWrite.call);
  assert.equal(finished.answer,marker('parent_foreground_done'));
  assert(f.s.toolProof.parent.includes(marker('parent_wrote')));
  const notice=await call('宿主业务结果通知：写入 A32 私有合成效果，finished。');
  assert.equal(notice.answer,marker('parent_notice_done'));
});
