import {randomUUID} from 'node:crypto';
import {describe,expect,it,vi} from 'vitest';
import {managedGitBaseSchema,type ManagedGitBase} from '../agent/managed-work-boundary';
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

function dispatch(base:ManagedGitBase,read:()=>ManagedGitBase|null){
  const signal=new AbortController().signal;
  const run={taskId:randomUUID(),runId:randomUUID(),turnId:randomUUID(),managedContext:{managedMcpTools:['wy_work_dispatch']}};
  const member=randomUUID(),attemptId=randomUUID();
  const row={id:attemptId,member_id:member,request_key:'fixture-request'};
  const task={id:'second',goal:'Preserve the integrated change',access:{mode:'write',workspace:'isolated-worktree'}};
  const delegateManaged=vi.fn((_id:string,_input:unknown,options:{assertAuthorized:()=>void,gitBase:ManagedGitBase})=>{
    options.assertAuthorized();
    return options.gitBase;
  });
  const tools=new BotHostTools({
    runs:{active:()=>run},
    actors:{isManagedTask:()=>true,resolve:()=>run,snapshot:()=>({team:{allMemberBindings:[{
      id:member,config:{model:{kind:'profile',model:'fixture',profileId:randomUUID()}}
    }]}})},
    runtime:{context:{withEffect:(_identity:unknown,_action:string,issue:()=>unknown)=>issue(),hasEffectBinding:()=>true}},
    attempts:{row:()=>row,beginDispatch:()=>({mayIssueNative:true,gitBase:base}),
      assertNativeIntent:()=>({row,gitBase:read(),current:{node:{contract:{task}}}}),reconcileDelegation:vi.fn()},
    delegations:{managedTarget:()=>({revision:1}),delegateManaged},
  } as unknown as ConstructorParameters<typeof BotHostTools>[0]);
  const result=tools.call({run,signal} as unknown as Parameters<BotHostTools['call']>[0],'wy_work_dispatch',{attemptId},signal);
  return {result,delegateManaged};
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
    await expect(dispatch(base,read).result).rejects.toThrow('实际前置 Git 集成基线在原派发期间已变化');
    expect(read).toHaveBeenCalledTimes(2);
  });
});
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
it('replays the exact IES326 second author dispatch source and intent readback',async()=>{
  const b=readFileSync('../original-base.json');
  expect(createHash('sha256').update(b).digest('hex')).toBe('ee0c06d5ce7d5fa17f12c4f64e1fc63c90d1178e5f49c735c8b3baf7a28398b9');
  const intent=JSON.parse(b.toString()),parsed=managedGitBaseSchema.parse(intent);
  expect(parsed).toStrictEqual(intent);
  expect(Object.keys(intent.source)).toEqual(['path','device','inode','directoryId']);
  expect(Object.keys(parsed.source!)).toEqual(['directoryId','path','device','inode']);
  expect(JSON.stringify(parsed)).not.toBe(JSON.stringify(intent));
  const {result,delegateManaged}=dispatch(intent,()=>parsed);
  await expect(result).resolves.toStrictEqual(intent);
  expect(delegateManaged).toHaveBeenCalledTimes(1);
});
