import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {setImmediate as afterIO} from 'node:timers/promises';
import {describe,it,expect,vi} from 'vitest';
import {compileManagedContext} from '../managed-context';
import {FakeAppServer,FakeChild,until} from '../test-doubles';
import {CodexAppServerInstance,previewLiveCodexSubscription} from './codex-app-server';

vi.mock('node:child_process',async importOriginal=>{
  const actual=await importOriginal<typeof import('node:child_process')>();
  return {...actual,spawn:vi.fn(actual.spawn)};
});

const executable={path:'/fixture/codex',version:'0.173.0'};
const spec=compileManagedContext({soul:'Synthetic calibration role',scope:'Only inert test text',sop:'Read no external material',common:'No effect'});
const account=(userId='fixture-user',route='fixture-route')=>({requiresOpenaiAuth:true,userId,account:{type:'chatgpt',email:null,planType:'plus',workspaceName:null},workspaceRouting:{chatgptAccountId:route,backendOrigin:'https://chatgpt.com',accountRoutingOverride:'NO_CONSTRAINT'}});
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
// A deterministic expectation minted only inside this local protocol fixture.
const accountDigest=(a=account())=>sha([sha([a.userId,a.account.email,a.account.planType,a.account.workspaceName,a.workspaceRouting.chatgptAccountId,a.workspaceRouting.backendOrigin,a.workspaceRouting.accountRoutingOverride]),executable.path,executable.version]);
const binding={schema:1,version:'0.173.0',profileId:'fixture-profile',scopeDigest:'b'.repeat(64),accountDigest:accountDigest(),model:'fixture-exact',requestedEffort:'high',effectiveEffort:'high',offeringDigest:'c'.repeat(64)};
function setup(initial=account(),options:{deferRead?:number;notifyAtRead?:number;resume?:string;deferCompactAck?:boolean}={}){
  let current:any=initial,reads=0,held:any;
  let replyCompaction:(()=>void)|undefined;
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
    else if(m.method==='turn/interrupt')s.reply(m.id,{});
    else if(m.method==='thread/compact/start'){
      if(options.deferCompactAck)replyCompaction=()=>s.reply(m.id,{});
      else s.reply(m.id,{});
    }
  });
  const driver=new CodexAppServerInstance(()=>child.asChild());
  // Driver interface before DEV111 has no guard; the cast lets the same test
  // exercise the old driver and exposes the actual unsafe acceptance.
  const openOptions={executable,cwd:'/fixture/work',env:{},tier:'ask' as const,readOnly:true,model:binding.model,managedEffort:binding.requestedEffort,managedContext:spec,codexSubscriptionBinding:binding,resumeNativeId:options.resume} as any;
  const input={clientInputId:'request-1',model:binding.model,effort:binding.requestedEffort,tier:'ask' as const,text:'Inert marker only'};
  return {driver,server,openOptions,input,setAccount:(a:any)=>current=a,reads:()=>reads,compactionAck:()=>replyCompaction?.(),
    replyHeld:()=>{if(!held)throw Error('no exact pending account read');const h=held;held=undefined;h.s.reply(h.m.id,current);}};
}
describe('M17 strict bound subscription issuance, no real supplier or ACL in this unit test',()=>{
  it.each(['initial','final'] as const)('only uses the cold account deadline for the initial subscription preview (%s slow)',async slow=>{
    vi.useFakeTimers();
    const child=Object.assign(new FakeChild(),{signalCode:null});
    child.on('exit',(code,signal)=>child.emit('close',code,signal));
    let accountReads=0;
    const server=new FakeAppServer(child,(m,s)=>{
      if(m.method==='initialize')s.reply(m.id,{userAgent:'fixture'});
      else if(m.method==='model/list')s.reply(m.id,{data:[{model:'fixture-exact',displayName:'Fixture',
        supportedReasoningEfforts:[{reasoningEffort:'high'}],defaultReasoningEffort:'high'}],nextCursor:null});
      else if(m.method==='account/read'){
        accountReads++;
        const firstSlowRead=slow==='initial'?1:2;
        if(accountReads===firstSlowRead)return;
        if(accountReads===firstSlowRead+1){
          setTimeout(()=>{if(!child.stdout.destroyed)s.reply(m.id,account());},4500);
        }else s.reply(m.id,account());
      }
    });
    const mockedSpawn=vi.mocked(spawn).mockReturnValueOnce(child.asChild());
    try{
      const outcome=previewLiveCodexSubscription(executable.path,'/fixture/work',{},[])
        .then(result=>({result}),error=>({error:error.code}));
      await vi.advanceTimersByTimeAsync(8_000);
      // The model directory also lets the native stderr pipe finish its current I/O.
      await afterIO();
      await vi.advanceTimersByTimeAsync(8_000);
      if(slow==='initial')expect(await outcome).toMatchObject({result:{models:[{id:'fixture-exact'}]}});
      else expect(await outcome).toEqual({error:'TIMEOUT'});
      expect(server.calls('account/read')).toHaveLength(3);
      expect(server.calls('account/read').every(m=>m.params.refreshToken===false)).toBe(true);
      expect(server.calls('thread/start')).toHaveLength(0);
      expect(server.calls('turn/start')).toHaveLength(0);
    }finally{mockedSpawn.mockClear();vi.useRealTimers();}
  });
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

  it.each(['account/updated','model/rerouted'] as const)('does not certify a terminal after the original selection was invalidated by %s',async method=>{
    const f=setup(),events:import('../driver').DriverEvent[]=[];f.driver.on(e=>events.push(e));
    try{
      await f.driver.open(f.openOptions);await f.driver.prepareManagedSubscriptionTurn(f.input);await f.driver.startTurn(f.input);
      const change=method==='account/updated'?{authMode:'chatgpt'}:{threadId:'fixture-thread',turnId:'native-turn',fromModel:'fixture-exact',toModel:'fixture-alternate'};
      f.server.notify(method,change);
      await until(()=>f.server.calls('turn/interrupt').length===1);
      f.server.notify(method,change);
      f.server.notify('turn/completed',{threadId:'fixture-thread',turn:{id:'native-turn',status:'completed'}});
      await until(()=>events.some(e=>e.type==='turn.completed'));
      const terminal=events.find(e=>e.type==='turn.completed');
      expect(terminal).toMatchObject({nativeTurnId:'native-turn',status:'unknown'});
      expect(terminal).not.toHaveProperty('codexUsageTerminal');
      const invalidation=events.findIndex(e=>e.type==='unusable');
      expect(invalidation).toBeGreaterThanOrEqual(0);expect(invalidation).toBeLessThan(events.indexOf(terminal!));
      await expect(f.driver.prepareManagedSubscriptionTurn({...f.input,clientInputId:'new-input'})).rejects.toThrow();
      await expect(f.driver.command('compact')).rejects.toThrow();
      expect(f.server.calls('turn/interrupt').map(request=>request.params)).toEqual([{threadId:'fixture-thread',turnId:'native-turn'}]);
      expect(f.server.calls('turn/start')).toHaveLength(1);expect(f.server.calls('thread/compact/start')).toHaveLength(0);
    }finally{await f.driver.close();}
  });

  it('leaves the exact managed turn intact when another thread reports a model change',async()=>{
    const f=setup(),events:import('../driver').DriverEvent[]=[];f.driver.on(e=>events.push(e));
    try{
      await f.driver.open(f.openOptions);await f.driver.prepareManagedSubscriptionTurn(f.input);await f.driver.startTurn(f.input);
      f.server.notify('model/rerouted',{threadId:'other-thread',turnId:'other-turn',fromModel:'fixture-exact',toModel:'fixture-alternate'});
      f.server.notify('turn/completed',{threadId:'fixture-thread',turn:{id:'native-turn',status:'completed'}});
      await until(()=>events.some(e=>e.type==='turn.completed'));
      expect(events.find(e=>e.type==='turn.completed')).toMatchObject({nativeTurnId:'native-turn',status:'completed',codexUsageTerminal:{nativeThreadId:'fixture-thread'}});
      expect(events.some(e=>e.type==='unusable')).toBe(false);
      expect(f.server.calls('turn/interrupt')).toHaveLength(0);
    }finally{await f.driver.close();}
  });

  it('withholds the manual compaction receipt if the account changes after the native terminal but before acknowledgement',async()=>{
    const f=setup(account(),{deferCompactAck:true}),events:import('../driver').DriverEvent[]=[];f.driver.on(e=>events.push(e));
    try{
      await f.driver.open(f.openOptions);
      const compact=f.driver.command('compact');void compact.catch(()=>{});
      await until(()=>f.server.calls('thread/compact/start').length===1);
      const threadId='fixture-thread',turnId='compact-turn',item={id:'compact-item',type:'contextCompaction'};
      f.server.notify('turn/started',{threadId,turn:{id:turnId}});
      f.server.notify('item/started',{threadId,turnId,item});f.server.notify('item/completed',{threadId,turnId,item});
      f.server.notify('turn/completed',{threadId,turn:{id:turnId,status:'completed'}});
      f.server.notify('account/updated',{authMode:'chatgpt'});
      await until(()=>events.some(e=>e.type==='unusable'));f.compactionAck();
      await expect(compact).rejects.toThrow('账号状态已变化');
      expect(events.some(e=>e.type==='native'&&e.name==='host/codex-managed-manual-compaction')).toBe(false);
    }finally{await f.driver.close();}
  });
});
