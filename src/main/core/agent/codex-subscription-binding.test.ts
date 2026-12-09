import {PassThrough} from 'node:stream';
import {describe,expect,it,vi} from 'vitest';
import {bindCodexSubscriptionTarget,codexSubscriptionAccountFingerprint,codexSubscriptionBindingSchema,readCodexSubscriptionAccount} from './codex-subscription-binding';
import {CodexCatalogReader} from './drivers/codex-catalog';
import type {JsonlRpcPeer} from './jsonl-rpc';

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
