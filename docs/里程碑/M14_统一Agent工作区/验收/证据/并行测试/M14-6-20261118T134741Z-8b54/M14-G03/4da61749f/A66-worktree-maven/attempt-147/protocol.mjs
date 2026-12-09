import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { claudeReply, defer, latestUserText, nativeBackgroundNotice } from '../a32-recheck/protocol.mjs';
import { codexToolCall,listedAvailable } from '../a26-recheck/codex-mcp.mjs';
import { backgroundCommand,parentWrite,roleTitle,secondFile } from './fixture.mjs';

export const modelIds={parent:'a66-claude-parent',first:'a66-claude-background',second:'a66-codex-worktree'};
export const input={parent:'A66_START_TWO_EXPLICIT_WORKTREES',first:'A66_CLAUDE_CHILD_BACKGROUND_INPUT',
  second:'A66_CODEX_CHILD_WRITE_INPUT',parentDone:'A66_PARENT_CONTINUED_IN_SAME_ROUND',
  firstDone:'A66_CLAUDE_CHILD_FOREGROUND_END',secondDone:'A66_CODEX_CHILD_DONE'};
const quote=value=>"'"+value.replaceAll("'","'\\''")+"'";
function claudeAction(body,short,args) {
  const tool=(body.tools??[]).find(t=>t.name===short||t.name.endsWith('__'+short));
  assert(tool,'actual Claude tool not advertised: '+short);
  return {tool,args,callId:'toolu_'+randomUUID().replaceAll('-','')};
}
function rawClaudeReceipt(body,id) {
  const matches=(body.messages??[]).flatMap(message=>Array.isArray(message.content)?message.content:[])
    .filter(item=>item.type==='tool_result'&&item.tool_use_id===id);
  assert.equal(matches.length,1);
  const [row]=matches;
  return {isError:!!row.is_error,text:typeof row.content==='string'?row.content:
    row.content.filter(piece=>piece.type==='text').map(piece=>piece.text).join('\n')};
}

export function createFlow({profiles,cwd,base,unmanaged,getWorktree}) {
  const state={parentPhase:'start',stage:{},receipts:{},events:[],parentGate:defer(),secondGate:defer(),
    calls:{},startContext:{},closeRequested:false};
  function context(body,key) {
    const observed=JSON.stringify(body.messages??body.input);
    state.startContext[key]={baseline:observed.includes(base),dirty:observed.includes('2 个未提交文件'),
      failure:observed.includes('依赖安装失败')};
    assert(state.startContext[key].baseline&&state.startContext[key].dirty,
      'native child startup must disclose HEAD and omitted dirty file count');
  }
  function remember(role,call) {
    state.calls[role]=call.callId;
    state.events.push({role,tool:call.tool.name,id:call.callId,at:new Date().toISOString()});
    return {call,type:role};
  }
  function delegate(body,key,kind,extra={}) {
    const target=state.targets[kind];
    return remember('parent',claudeAction(body,'wy_delegate',{requestKey:'a66-'+key,
      profileId:target.profileId,profileRevision:target.revision,title:roleTitle,model:modelIds[key==='bad'?'first':key],
      instructions:input[key==='bad'?'first':key],access:'write',workspaceMode:'worktree',...extra}));
  }
  function confirmedChild(body,key) {
    const receipt=JSON.parse(claudeReply(body,state.calls.parent));
    assert.equal(receipt.workspaceMode,'worktree');
    assert.match(receipt.baseCommit,/^[a-f0-9]{40,64}$/);
    assert.equal(receipt.uncommittedFiles,2);
    assert.match(receipt.childTaskId,/^[0-9a-f-]{36}$/);
    state.receipts[key]=receipt;
  }
  async function next(kind,body) {
    if(state.closeRequested)return {answer:'A66 cleanup',type:'cleanup'};
    const latest=latestUserText(kind,body);
    if(body.model===modelIds.first) {
      assert.equal(kind,'claude');
      const notice=nativeBackgroundNotice(latest,state.calls.first);
      if (notice) {
        state.nativeNotice=notice;
        return {answer:'A66 background write finished',type:'background-notice'};
      }
      if(!state.stage.first){
        assert(latest.includes(input.first),'original hosted Claude identity');
        context(body,'first');
        const {root,work}=await getWorktree('first');
        state.stage.first='background-requested';
        return remember('first',claudeAction(body,'Bash',{command:backgroundCommand(root,work),
          description:'A66 optional isolated background edit',run_in_background:true}));
      }
      assert.equal(state.stage.first,'background-requested');
      state.firstNativeReceipt=claudeReply(body,state.calls.first);
      assert(/background/i.test(state.firstNativeReceipt));
      state.stage.first='foreground-returned';
      return {answer:input.firstDone,type:'first-foreground-returned'};
    }
    if(body.model===modelIds.second) {
      assert.equal(kind,'codex');
      if(!state.stage.second){
        assert(latest.includes(input.second),'original hosted Codex identity');
        context(body,'second');
        const {work}=await getWorktree('second');
        state.stage.second='held';
        await state.secondGate.promise;
        return remember('second',codexToolCall(body,'exec_command',{cmd:"printf 'A66_CODEX_CHILD_ONLY\\n' > "+quote(join(work,secondFile))+" && pwd -P",
          workdir:work,max_output_tokens:100}));
      }
      const result=(body.input??[]).find(item=>item.type==='function_call_output'&&item.call_id===state.calls.second);
      assert(result,'exact original second-child command receipt is absent');
      state.secondNativeReceipt=result.output;
      assert(JSON.stringify(result.output).includes('/packages/web'));
      state.stage.second='foreground-returned';
      return {answer:input.secondDone,type:'second-foreground-returned'};
    }
    assert.equal(kind,'claude');
    assert.equal(body.model,modelIds.parent);
    if(latest.includes('宿主子任务结果通知'))return {answer:'A66 private child completion received',type:'result-notification'};
    if(state.parentPhase==='done'&&latest.includes('宿主合并核对失败：')){
      assert(latest.includes('这是状态通知，不是新的真人授权。'));
      return {answer:'A66 verified the child commits remain separate. The parent merge is outside this fixture.',type:'merge-status-notification'};
    }
    if(state.parentPhase==='start'){
      assert(latest.includes(input.parent),'original Claude parent input');
      state.parentPhase='targets';
      return remember('parent',claudeAction(body,'wy_targets',{}));
    }
    if(state.parentPhase==='targets'){
      const targets=JSON.parse(claudeReply(body,state.calls.parent));
      state.targets=Object.fromEntries(Object.entries(profiles).map(([kind,id])=>[kind,listedAvailable(targets,id)]));
      state.parentPhase='reject-external-path';
      return delegate(body,'bad','claude',{workspacePath:unmanaged});
    }
    if(state.parentPhase==='reject-external-path'){
      state.hostileReceipt=rawClaudeReceipt(body,state.calls.parent);
      assert(state.hostileReceipt.isError||/error|invalid|unexpected|拒绝|失败/i.test(state.hostileReceipt.text));
      assert(!state.hostileReceipt.text.includes('childTaskId'),'path argument created a child task');
      state.parentPhase='one';
      return delegate(body,'first','claude');
    }
    if(state.parentPhase==='one'){
      confirmedChild(body,'first');
      state.parentPhase='two';
      return delegate(body,'second','codex');
    }
    if(state.parentPhase==='two'){
      confirmedChild(body,'second');
      state.parentPhase='held-before-parent-write';
      await state.parentGate.promise;
      state.parentPhase='parent-tool';
      return remember('parent',claudeAction(body,'Bash',{command:"printf 'A66_PARENT_ONLY\\n' > "+quote(join(cwd,parentWrite))+" && pwd -P",
        description:'A66 independent main-repository edit'}));
    }
    assert.equal(state.parentPhase,'parent-tool',JSON.stringify({context:latest.slice(0,1050),messageShapes:(body.messages??[]).slice(-4).map(row=>({role:row.role,blocks:typeof row.content==='string'?'string':row.content.map(block=>block.type)}))}));
    const response=claudeReply(body,state.calls.parent);
    assert(response.includes(cwd));
    state.parentNativeReceipt=response;
    state.parentPhase='done';
    return {answer:input.parentDone,type:'parent-foreground-returned'};
  }
  return {state,next,close(){state.closeRequested=true;state.parentGate.release();state.secondGate.release();}};
}
