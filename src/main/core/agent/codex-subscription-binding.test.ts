import {PassThrough} from 'node:stream';
import {describe,expect,it,vi} from 'vitest';
import {bindCodexSubscriptionTarget,codexSubscriptionAccountFingerprint,codexSubscriptionBindingSchema,readCodexSubscriptionAccount} from './codex-subscription-binding';
import {DriverError} from './driver';
import {CodexCatalogReader} from './drivers/codex-catalog';
import {JsonlRpcPeer} from './jsonl-rpc';

const account=(userId='fixture-user',route='fixture-account')=>({requiresOpenaiAuth:true,userId,account:{type:'chatgpt',email:null,planType:'plus',workspaceName:null},
  workspaceRouting:{chatgptAccountId:route,backendOrigin:'https://chatgpt.com',accountRoutingOverride:'NO_CONSTRAINT'}});
const exe={path:'/fixture/codex',version:'0.173.0'};
const model={id:'fixture-sol',name:'Fixture Sol',efforts:['medium','high'],defaultEffort:'medium'};
const binding=(rows=[model],effort:string|null='high')=>bindCodexSubscriptionTarget({profileId:'fixture-profile',scopeDigest:'a'.repeat(64),executable:exe,model:model.id,effort,
  catalog:{accountFingerprint:codexSubscriptionAccountFingerprint(account())!,models:rows}});
describe('live Codex account and exact model target (synthetic metadata)',()=>{
  it('uses the real user and routing identities, not an email/plan alias',()=>{
    expect(codexSubscriptionAccountFingerprint(account())).toMatch(/^[a-f0-9]{64}$/);
    expect(codexSubscriptionAccountFingerprint(account('another-user'))).not.toBe(codexSubscriptionAccountFingerprint(account()));
    expect(codexSubscriptionAccountFingerprint(account('fixture-user','another-route'))).not.toBe(codexSubscriptionAccountFingerprint(account()));
    for(const raw of [{...account(),userId:null},{...account(),requiresOpenaiAuth:false},{...account(),workspaceRouting:null},
      {...account(),account:{type:'apiKey'}},{...account(),workspaceRouting:{...account().workspaceRouting,chatgptAccountId:''}}])
      expect(codexSubscriptionAccountFingerprint(raw)).toBeUndefined();
  });
  it('uses only native account/read without a refresh or raw identity result',async()=>{
    const call=vi.fn(async()=>account());
    const result=await readCodexSubscriptionAccount({call} as unknown as JsonlRpcPeer);
    expect(call).toHaveBeenCalledExactlyOnceWith('account/read',{refreshToken:false},3500);
    expect(result).toBe(codexSubscriptionAccountFingerprint(account()));
  });
  it('retries one timed-out read on the same peer and ignores its late response',async()=>{
    vi.useFakeTimers();
    const input=new PassThrough(),output=new PassThrough();
    const requests:{id:number;method:string;params:unknown}[]=[];
    output.on('data',(bytes:Buffer)=>requests.push(JSON.parse(bytes.toString())));
    const peer=new JsonlRpcPeer(input,output,{notification:()=>{},request:()=>{}});
    try{
      const received=readCodexSubscriptionAccount(peer).then(value=>({value}),error=>({error}));
      await vi.advanceTimersByTimeAsync(3500);
      expect(requests).toEqual([1,2].map(id=>({id,method:'account/read',params:{refreshToken:false}})));
      input.write(JSON.stringify({id:1,result:account('stale-user')})+'\n');
      input.write(JSON.stringify({id:2,result:account()})+'\n');
      await expect(received).resolves.toEqual({value:codexSubscriptionAccountFingerprint(account())});
    }finally{
      peer.close(new DriverError('EXITED','fixture ended'));
      input.end();output.end();vi.useRealTimers();
    }
  });
  it.each([true,false])('bounds a slow startup read without using the first late reply (fresh reply %s)',async fresh=>{
    vi.useFakeTimers();
    const input=new PassThrough(),output=new PassThrough();
    const ids:number[]=[];
    output.on('data',(bytes:Buffer)=>ids.push(JSON.parse(bytes.toString()).id));
    const peer=new JsonlRpcPeer(input,output,{notification:()=>{},request:()=>{}});
    try{
      const result=readCodexSubscriptionAccount(peer,'open').then(value=>({value}),e=>({error:e.code}));
      await vi.advanceTimersByTimeAsync(3500);
      expect(ids).toEqual([1,2]);
      await vi.advanceTimersByTimeAsync(3850);
      input.write(JSON.stringify({id:1,result:account('late-initial')})+'\n');
      if(fresh)input.write(JSON.stringify({id:2,result:account()})+'\n');
      await vi.advanceTimersByTimeAsync(7650);
      expect(await result).toEqual(fresh?{value:codexSubscriptionAccountFingerprint(account())}:{error:'TIMEOUT'});
      expect(ids).toEqual([1,2]);
    }finally{
      peer.close(new DriverError('EXITED','fixture ended'));
      input.end();output.end();vi.useRealTimers();
    }
  });
  it.each(['REJECTED','EXITED'] as const)('keeps the original %s without another read',async code=>{
    const failure=new DriverError(code,'synthetic native failure'),call=vi.fn().mockRejectedValue(failure);
    await expect(readCodexSubscriptionAccount({call} as unknown as JsonlRpcPeer)).rejects.toBe(failure);
    expect(call).toHaveBeenCalledExactlyOnceWith('account/read',{refreshToken:false},3500);
  });
  it('requires exact unique offering and explicit or confirmed default effort',()=>{
    expect(binding()).toMatchObject({model:'fixture-sol',requestedEffort:'high',effectiveEffort:'high'});
    expect(binding([model],null)).toMatchObject({requestedEffort:null,effectiveEffort:'medium'});
    expect(()=>binding([])).toThrow();expect(()=>binding([model,model])).toThrow();expect(()=>binding([model],'ultra')).toThrow();
    expect(()=>binding([{...model,defaultEffort:'other'}],null)).toThrow();
    expect(codexSubscriptionBindingSchema.safeParse({...binding(),effectiveEffort:'medium'}).success).toBe(false);
    expect(JSON.stringify(binding())).not.toContain('fixture-user');
  });
  it('rejects ambiguity across pages without changing ordinary directory deduplication',async()=>{
    const raw={model:model.id,displayName:model.name,supportedReasoningEfforts:model.efforts.map(reasoningEffort=>({reasoningEffort})),defaultReasoningEffort:model.defaultEffort};
    const get=()=>({call:vi.fn(async(_method:string,params:any)=>params.cursor?{data:[raw],nextCursor:null}:{data:[raw],nextCursor:'next'})}) as unknown as JsonlRpcPeer;
    await expect(new CodexCatalogReader(get()).read(undefined,{attempts:1,strict:true})).rejects.toThrow('歧义');
    await expect(new CodexCatalogReader(get()).read(undefined,{attempts:1})).resolves.toMatchObject({models:[model],confirmed:true});
  });
  it('does not accept built-in fallback as the current live offering',async()=>{
    const stderr=new PassThrough();
    const peer={call:vi.fn(async()=>{stderr.write('failed to refresh available models\n');return{data:[{model:model.id,displayName:model.name,supportedReasoningEfforts:[{reasoningEffort:'high'}]}]};})} as unknown as JsonlRpcPeer;
    try{await expect(new CodexCatalogReader(peer,stderr).read(undefined,{attempts:1,strict:true})).resolves.toMatchObject({confirmed:false});}finally{stderr.end();}
  });
});
