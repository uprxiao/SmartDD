import {createHash} from 'node:crypto';
import {describe,it,expect} from 'vitest';
import {compileManagedContext} from '../managed-context';
import {FakeAppServer,FakeChild,until} from '../test-doubles';
import {CodexAppServerInstance} from './codex-app-server';

const executable={path:'/fixture/codex',version:'0.173.0'};
const spec=compileManagedContext({soul:'Synthetic calibration role',scope:'Only inert test text',sop:'Read no external material',common:'No effect'});
const account=(userId='fixture-user',route='fixture-route')=>({requiresOpenaiAuth:true,userId,account:{type:'chatgpt',email:null,planType:'plus',workspaceName:null},workspaceRouting:{chatgptAccountId:route,backendOrigin:'https://chatgpt.com',accountRoutingOverride:'NO_CONSTRAINT'}});
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
// A deterministic expectation minted only inside this local protocol fixture.
const accountDigest=(a=account())=>sha([sha([a.userId,a.account.email,a.account.planType,a.account.workspaceName,a.workspaceRouting.chatgptAccountId,a.workspaceRouting.backendOrigin,a.workspaceRouting.accountRoutingOverride]),executable.path,executable.version]);
const binding={schema:1,version:'0.173.0',profileId:'fixture-profile',scopeDigest:'b'.repeat(64),accountDigest:accountDigest(),model:'fixture-exact',requestedEffort:'high',effectiveEffort:'high',offeringDigest:'c'.repeat(64)};
function setup(initial=account(),options:{deferRead?:number;notifyAtRead?:number;resume?:string}={}){
  let current:any=initial,reads=0,held:any;
  const child=new FakeChild(),server=new FakeAppServer(child,(m,s)=>{
    if(m.method==='initialize')s.reply(m.id,{userAgent:'fixture'});
    else if(m.method==='config/read')s.reply(m.id,{config:{developer_instructions:null}});
    else if(m.method==='account/read'){
      reads++;if(options.deferRead===reads){held={m,s};return;}
      if(options.notifyAtRead===reads)s.notify('account/updated',{authMode:'chatgpt',reason:'workspaceRoutingReady'});
      s.reply(m.id,current);
    }else if(m.method==='thread/start'||m.method==='thread/resume')s.reply(m.id,{thread:{id:options.resume??'fixture-thread'},model:'fixture-exact',reasoningEffort:'high'});
    else if(m.method==='skills/list')s.reply(m.id,{data:[]});
    else if(m.method==='turn/start'){s.notify('turn/started',{threadId:options.resume??'fixture-thread',turn:{id:'native-turn'}});s.reply(m.id,{turn:{id:'native-turn'}});}
    else if(m.method==='thread/compact/start')s.reply(m.id,{});
  });
  const driver=new CodexAppServerInstance(()=>child.asChild());
  // Driver interface before DEV111 has no guard; the cast lets the same test
  // exercise the old driver and exposes the actual unsafe acceptance.
  const openOptions={executable,cwd:'/fixture/work',env:{},tier:'ask' as const,readOnly:true,model:binding.model,managedEffort:binding.requestedEffort,managedContext:spec,codexSubscriptionBinding:binding,resumeNativeId:options.resume} as any;
  const input={clientInputId:'request-1',model:binding.model,effort:binding.requestedEffort,tier:'ask' as const,text:'Inert marker only'};
  return {driver,server,openOptions,input,setAccount:(a:any)=>current=a,reads:()=>reads,
    replyHeld:()=>{if(!held)throw Error('no exact pending account read');const h=held;held=undefined;h.s.reply(h.m.id,current);}};
}
describe('M17 strict bound subscription issuance, no real supplier or ACL in this unit test',()=>{
  it.each([undefined,'original-thread'])('rejects a different actual account before native open (%s)',async resume=>{
    const f=setup(account('different-user'),{resume});
    try{await expect(f.driver.open(f.openOptions)).rejects.toThrow();
      expect(f.server.calls('thread/start')).toHaveLength(0);expect(f.server.calls('thread/resume')).toHaveLength(0);
    }finally{await f.driver.close();}
  });
  it('rejects a missing current account and an unfrozen direct native turn',async()=>{
    const missing=setup({requiresOpenaiAuth:true,account:null} as any);
    try{await expect(missing.driver.open(missing.openOptions)).rejects.toThrow();expect(missing.server.calls('thread/start')).toHaveLength(0);}finally{await missing.driver.close();}
    const f=setup();
    try{await f.driver.open(f.openOptions);await expect(f.driver.startTurn(f.input)).rejects.toThrow();expect(f.server.calls('turn/start')).toHaveLength(0);}finally{await f.driver.close();}
  });
  it('requires the current native account immediately before the original input and rejects a changed route',async()=>{
    const f=setup();
    try{await f.driver.open(f.openOptions);f.setAccount(account('fixture-user','different-route'));
      await expect((f.driver as any).prepareManagedSubscriptionTurn(f.input)).rejects.toThrow();
      expect(f.server.calls('turn/start')).toHaveLength(0);
    }finally{await f.driver.close();}
  });
  it('issues only one exact, currently verified native input after the host preparation receipt',async()=>{
    const f=setup();
    try{await f.driver.open(f.openOptions);const pending=await (f.driver as any).prepareManagedSubscriptionTurn(f.input);
      pending.assertCurrent();await expect(f.driver.startTurn(f.input)).resolves.toMatchObject({nativeTurnId:'native-turn'});
      expect(f.server.calls('turn/start')).toHaveLength(1);
      expect(f.server.calls('turn/start')[0].params).toMatchObject({clientUserMessageId:f.input.clientInputId,model:'fixture-exact',effort:'high'});
      expect(()=>pending.assertCurrent()).toThrow();
      expect(f.server.calls('account/read').every(m=>m.params.refreshToken===false)).toBe(true);
    }finally{await f.driver.close();}
  });
  it('invalidates original preparation on account notification between metadata read and native issue',async()=>{
    const f=setup();
    try{await f.driver.open(f.openOptions);const pending=await (f.driver as any).prepareManagedSubscriptionTurn(f.input);
      f.server.notify('account/updated',{authMode:'chatgpt',reason:'workspaceRoutingReady'});await until(()=>{try{pending.assertCurrent();return false;}catch{return true;}});
      await expect(f.driver.startTurn(f.input)).rejects.toThrow();expect(f.server.calls('turn/start')).toHaveLength(0);
    }finally{await f.driver.close();}
  });
  it('stops asynchronous preparation without clearing the original stop or dispatching',async()=>{
    const f=setup(account(),{deferRead:3});
    try{await f.driver.open(f.openOptions);
      const pending=(f.driver as any).prepareManagedSubscriptionTurn(f.input);
      await until(()=>f.reads()===3);await f.driver.interrupt();f.replyHeld();
      await expect(pending).rejects.toThrow();expect(f.server.calls('turn/start')).toHaveLength(0);
    }finally{await f.driver.close();}
  });
  it('requires a fresh stable second observation before thread open after an initial routing notification',async()=>{
    for(const n of [1,2]){
      const f=setup(account(),{notifyAtRead:n});
      try{
        if(n===1)await expect(f.driver.open(f.openOptions)).resolves.toMatchObject({nativeId:'fixture-thread'});
        else await expect(f.driver.open(f.openOptions)).rejects.toThrow();
        expect(f.server.calls('thread/start')).toHaveLength(n===1?1:0);
        expect(f.server.calls('account/read')).toHaveLength(2);
      }finally{await f.driver.close();}
    }
  });
  it('rejects original manual compaction if the current bound account changed',async()=>{
    const f=setup();
    try{await f.driver.open(f.openOptions);f.setAccount(account('different-user'));
      await expect(f.driver.command('compact')).rejects.toThrow();expect(f.server.calls('thread/compact/start')).toHaveLength(0);
    }finally{await f.driver.close();}
  });
});
