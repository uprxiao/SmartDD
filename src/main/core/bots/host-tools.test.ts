import {randomUUID} from 'node:crypto';
import {describe,expect,it,vi} from 'vitest';
import {managedGitBaseSchema,type ManagedGitBase} from '../agent/managed-work-boundary';
import {agentHostToolFailure} from '../applications/agent-host-tools';
import {BotHostTools} from './host-tools';

// A021: the first decision uses the registered directory. The recheck reads
// the original intent through the strict M14 schema, which orders its keys.
function dedicatedBase(){
  const repo={path:'/fixture/repo',device:'1',inode:'2'};
  return {repoRoot:repo.path,commitSha:'a'.repeat(40),source:{...repo,directoryId:randomUUID()},
    integration:{workRunId:randomUUID(),attemptId:randomUUID(),workspaceId:randomUUID(),artifactId:randomUUID(),
      versionId:randomUUID(),digest:'b'.repeat(64),receiptDigest:'c'.repeat(64),registeredHead:'d'.repeat(40),
      physical:{checkout:{path:'/fixture/integration',device:'1',inode:'3'},repo,
        common:{path:'/fixture/repo/.git',device:'1',inode:'4'},gitDir:{path:'/fixture/repo/.git/worktrees/integration',device:'1',inode:'5'}}}};
}

function dispatch(base:ManagedGitBase,read:()=>ManagedGitBase|null,options:{reattempt?:boolean;loseReceipt?:boolean;receiptUnreadable?:boolean}={}){
  const signal=new AbortController().signal;
  const run={taskId:randomUUID(),runId:randomUUID(),turnId:randomUUID(),managedContext:{managedMcpTools:['wy_work_dispatch']}};
  const member=randomUUID(),attemptId=randomUUID();
  const previous=options.reattempt?{id:randomUUID(),delegation_id:randomUUID(),agent_attempt_id:randomUUID(),agent_task_id:randomUUID()}:null;
  const row={id:attemptId,member_id:member,request_key:'fixture-request',previous_attempt_id:previous?.id};
  const task={id:'second',goal:'Preserve the integrated change',access:{mode:'write',workspace:'isolated-worktree'}};
  let delegationId:string|null=null;
  const issue=(_id:string,_input:unknown,request:{assertAuthorized:()=>void,gitBase:ManagedGitBase})=>{
    request.assertAuthorized();
    delegationId=randomUUID();
    if(options.loseReceipt)return Promise.reject(Error('fixture response lost'));
    return request.gitBase;
  };
  const delegateManaged=vi.fn(issue),reattemptManaged=vi.fn(issue);
  const reconcileDelegation=vi.fn(()=>{
    if(options.receiptUnreadable)throw Error('fixture receipt cannot be read');
    return {actual:{delegationId}};
  });
  const tools=new BotHostTools({
    runs:{active:()=>run},
    actors:{isManagedTask:()=>true,resolve:()=>run,snapshot:()=>({team:{allMemberBindings:[{
      id:member,config:{model:{kind:'profile',model:'fixture',profileId:randomUUID()}}
    }]}})},
    runtime:{context:{withEffect:(_identity:unknown,_action:string,issue:()=>unknown)=>issue(),hasEffectBinding:()=>true}},
    attempts:{row:(id:string)=>previous?.id===id?previous:row,beginDispatch:()=>({mayIssueNative:true,gitBase:base}),
      assertNativeIntent:()=>({row,gitBase:read(),current:{node:{contract:{task}}}}),reconcileDelegation},
    delegations:{managedTarget:()=>({revision:1}),delegateManaged,reattemptManaged},
    workRuntime:{assertNoticeUnissued:vi.fn()},
  } as unknown as ConstructorParameters<typeof BotHostTools>[0]);
  const result=tools.call({run,signal} as unknown as Parameters<BotHostTools['call']>[0],'wy_work_dispatch',{attemptId},signal);
  return {result,delegateManaged,reattemptManaged,reconcileDelegation,attemptId};
}

describe('A021 dedicated Git base recheck at the actual host dispatch boundary',()=>{
  it('keeps the original base and issues once when the schema only reordered source fields',async()=>{
    const base=dedicatedBase(),read=vi.fn(()=>managedGitBaseSchema.parse(base));
    const {result,delegateManaged}=dispatch(base,read);
    await expect(result).resolves.toStrictEqual(base);
    expect(read).toHaveBeenCalledTimes(2);
    expect(delegateManaged).toHaveBeenCalledTimes(1);
  });
  it.each(['head','directory','version','inode','missing'])('rejects a changed %s before issuing',async field=>{
    const base=dedicatedBase(),other=structuredClone(base);
    if(field==='head')other.commitSha='e'.repeat(40);
    if(field==='directory')other.source.directoryId=randomUUID();
    if(field==='version')other.integration.versionId=randomUUID();
    if(field==='inode')other.integration.physical.checkout.inode='6';
    const {result,delegateManaged}=dispatch(base,()=>field==='missing'?null:other);
    await expect(result).rejects.toThrow('实际前置 Git 集成基线在原派发期间已变化');
    expect(delegateManaged).not.toHaveBeenCalled();
  });
  it('checks again immediately before the worktree operation',async()=>{
    const base=dedicatedBase(),changed=structuredClone(base);
    changed.integration.receiptDigest='f'.repeat(64);
    const read=vi.fn().mockReturnValueOnce(base).mockReturnValue(changed);
    const {result}=dispatch(base,read);
    await expect(result).rejects.toThrow('实际前置 Git 集成基线在原派发期间已变化');
    await expect(result.catch(agentHostToolFailure)).resolves.toMatchObject({effectState:'not-started',attemptCount:0,retryable:false});
    expect(read).toHaveBeenCalledTimes(2);
  });

  it.each([false,true])('preserves the original attempt when an issued dispatch loses its reply (reattempt=%s)',async reattempt=>{
    const base=dedicatedBase();
    const {result,reconcileDelegation,attemptId,delegateManaged,reattemptManaged}=dispatch(base,()=>base,{reattempt,loseReceipt:true});
    await expect(result).rejects.toMatchObject({code:'UPSTREAM_RESULT_UNKNOWN',message:expect.stringContaining(attemptId)});
    await expect(result.catch(agentHostToolFailure)).resolves.toMatchObject({effectState:'unknown',attemptCount:1,retryable:false});
    expect(reconcileDelegation).toHaveBeenCalledExactlyOnceWith(attemptId);
    expect(delegateManaged).toHaveBeenCalledTimes(reattempt?0:1);
    expect(reattemptManaged).toHaveBeenCalledTimes(reattempt?1:0);
  });

  it('keeps a called dispatch pending when its original receipt cannot be reconciled',async()=>{
    const base=dedicatedBase();
    const {result,reconcileDelegation,attemptId}=dispatch(base,()=>base,{loseReceipt:true,receiptUnreadable:true});
    await expect(result).rejects.toMatchObject({code:'UPSTREAM_RESULT_UNKNOWN',message:expect.stringContaining(attemptId)});
    expect(reconcileDelegation).toHaveBeenCalledExactlyOnceWith(attemptId);
  });
});

describe('A053 software receipt lookup',()=>{
  it('returns an explicit missing record for a rejected key and preserves the original receipt without issuing work',async()=>{
    const name='wy_work_software_receipt',signal=new AbortController().signal;
    const run={taskId:randomUUID(),runId:randomUUID(),turnId:randomUUID(),managedContext:{managedMcpTools:[name]}};
    const context={run,signal} as unknown as Parameters<BotHostTools['call']>[0];
    const attemptId=randomUUID(),original={operationRef:randomUUID(),status:'pass'};
    const receipt=vi.fn().mockReturnValueOnce(null).mockReturnValueOnce(original),verify=vi.fn();
    const authorize=vi.fn().mockReturnValue(true);
    const tools=new BotHostTools({
      runs:{active:()=>run},actors:{isManagedTask:()=>true,resolve:()=>run},
      runtime:{authorize},softwareEvidence:{receipt,verify},
    } as unknown as ConstructorParameters<typeof BotHostTools>[0]);
    const read=(clientRequestId:string)=>tools.call(context,name,{attemptId,clientRequestId},signal);
    await expect(read('qa-full28-round2')).resolves.toMatchObject({found:false,clientRequestId:'qa-full28-round2'});
    await expect(read('qa-full28-round1')).resolves.toEqual(original);
    authorize.mockReturnValue(false);
    await expect(read('qa-full28-round1')).rejects.toThrow('授权不可核');
    expect(receipt).toHaveBeenCalledTimes(2);
    expect(verify).not.toHaveBeenCalled();
  });
});

it('A053 exposes the same observer round contract to the assigning lead and the QA member',()=>{
  for(const name of ['wy_work_prepare_attempt','wy_work_verify_software']){
    const run={taskId:randomUUID(),runId:randomUUID(),turnId:randomUUID(),managedContext:{managedMcpTools:[name]}};
    const tools=new BotHostTools({runs:{active:()=>run},actors:{isManagedTask:()=>true}} as unknown as ConstructorParameters<typeof BotHostTools>[0]);
    const catalogue=tools.list({run,signal:new AbortController().signal} as unknown as Parameters<BotHostTools['list']>[0]);
    expect(catalogue).toEqual([expect.objectContaining({name,description:expect.stringContaining('observation.runs')})]);
  }
});
