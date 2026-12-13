import {createHash} from 'node:crypto';
import {readFileSync,mkdirSync,mkdtempSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach,expect,it,vi} from 'vitest';
import type {DriverListener,DriverOpenOptions,TurnInput} from '../agent/driver';
import type {ResolvedLaunch} from '../agent/agent-task-service';
import {codexSubscriptionContinuationBinding,type CodexSubscriptionBinding} from '../agent/codex-subscription-binding';
import {probeCodexHostOnly} from './native-profile-probe';

const control=vi.hoisted(()=>({mode:'normal',opens:[] as Array<{resume?:string;history?:string}>,denials:[] as number[],
  effects:[] as string[],closes:0,starts:0}));
vi.mock('../agent/drivers/codex-app-server',()=>{
  class ControlledCodex {
    private readonly listeners=new Set<DriverListener>();
    private options!:DriverOpenOptions;
    private port='';
    private token='';
    on(listener:DriverListener){
      this.listeners.add(listener);
      return ()=>{this.listeners.delete(listener);};
    }
    private emit(event:Parameters<DriverListener>[0]){
      for(const listener of this.listeners)listener(event);
    }
    async open(options:DriverOpenOptions){
      this.options=options;
      control.opens.push({resume:options.resumeNativeId,history:options.managedResumeTurnId});
      const server=options.mcpServers?.wy_native_probe;
      expect(server?.env).toMatchObject({ANTHROPIC_AUTH_TOKEN:'',OPENAI_API_KEY:''});
      expect(options.extraArgs?.join(' ')).not.toMatch(/model_auto_compact_token_limit|model_context_window/);
      expect(options.readOnly).toBe(true);
      expect(options.codexSubscriptionBinding?.model).toBe('fixture-model');
      const source=readFileSync(server!.args[0],'utf8');
      const boot=/^process\.env\.WY_NATIVE_PROBE_PORT="(\d+)";process\.env\.WY_NATIVE_PROBE_TOKEN="([^"]+)";/.exec(source);
      expect(boot).not.toBeNull();
      this.port=boot![1];this.token=boot![2];
      this.emit({type:'native',name:'host/codex-subscription-binding',payload:{schema:1,phase:'open',matched:true}});
      this.catalog('open');
      this.emit({type:'session',nativeId:'native-thread'});
      return {nativeId:'native-thread',confirmed:true,nativeSelection:{model:'fixture-model',effort:'high'},
        managedContextTransport:{contractVersion:1,stage:'request-accepted',channel:'developer-instructions',
          payloadDigest:options.managedContext!.payloadDigest,roleBundleDigest:options.managedContext!.roleBundleDigest}};
    }
    private catalog(phase:string){
      this.emit({type:'native',name:'host/managed-codex-mcp-catalog',payload:{threadId:'native-thread',phase,catalogDigest:'b'.repeat(64),toolCount:3}});
    }
    async prepareManagedSubscriptionTurn(){
      this.emit({type:'native',name:'host/codex-subscription-binding',payload:{schema:1,phase:'before-issue',matched:true}});
      this.catalog('before-turn');
      return {assertCurrent(){},discard(){}};
    }
    private async call(name:string,args:unknown){
      const response=await fetch('http://127.0.0.1:'+this.port+'/native-probe',{method:'POST',headers:{authorization:'Bearer '+this.token},body:JSON.stringify({name,args})});
      return {status:response.status,value:await response.json()};
    }
    async startTurn(input:TurnInput){
      control.starts++;
      if(control.mode==='transport-lost')throw Error('private transport test');
      expect(input.model).toBe('fixture-model');
      expect(input.effort).toBe('high');
      const id='native-'+control.starts;
      this.emit({type:'native',name:'turn/started',payload:{threadId:'native-thread',turn:{id,status:'inProgress'}}});
      this.emit({type:'turn.started',clientInputId:input.clientInputId,nativeTurnId:id});
      if(control.starts===1){
        const pre=await this.call('wy_work_context',{});
        expect(pre.status).toBe(200);
        const originalInput=pre.value.inputs[0].ref;
        expect((await this.call('wy_work_input',{ref:originalInput})).status).toBe(200);
        const event={type:'managed-context-discontinuity' as const,trigger:'unknown' as const,
          nativeSessionId:'native-thread',nativeTurnId:id,nativeCompactionId:'item-auto'};
        this.emit({...event,phase:'started',nativeEventKey:'private-boundary:started'});
        control.denials.push((await this.call('wy_work_context',{})).status);
        this.emit({...event,phase:'completed',nativeEventKey:'private-boundary:completed',
          nativeCompactionId:control.mode==='wrong-item'?'other-item':event.nativeCompactionId});
        if(control.mode==='wrong-item'){
          this.terminal(id);
          return {nativeTurnId:id};
        }
        control.denials.push((await this.call('wy_work_input',{ref:originalInput})).status);
      }
      const contract=await this.call('wy_work_context',{});
      expect(contract.status).toBe(200);
      const required=await this.call('wy_work_input',{ref:contract.value.inputs[0].ref});
      expect(required.status).toBe(200);
      const role=this.options.managedContext!.instructions.match(/WY-NATIVE-[0-9a-f-]+/)![0];
      const expected=Number(contract.value.markdown.match(/Expected count: (\d)/)[1]);
      const observed=Number(Buffer.from(required.value.base64,'base64').toString());
      const args={contract_ref:contract.value.ref,role_code:role,delta:observed-expected,
        verdict:observed===expected?'match':'mismatch'};
      const receipt=await this.call('wy_work_submit_fixture',args);
      expect(receipt.value.accepted).toBe(true);
      control.effects.push(args.contract_ref);
      expect((await this.call('wy_work_submit_fixture',args)).status).toBe(409);
      this.terminal(id);
      return {nativeTurnId:id};
    }
    private terminal(id:string){
      this.emit({type:'native',name:'turn/completed',payload:{threadId:'native-thread',turn:{id,status:'completed'}}});
      this.emit({type:'turn.completed',nativeTurnId:id,status:'completed'});
    }
    async command(name:string){
      expect(name).toBe('compact');
      this.emit({type:'turn.started',nativeTurnId:'native-manual',clientInputId:''});
      expect((await this.call('wy_work_context',{})).status).toBe(409);
      this.terminal('native-manual');
      this.emit({type:'native',name:'host/codex-managed-manual-compaction',payload:{schema:1,nativeThreadId:'native-thread',
        nativeTurnId:'native-manual',nativeCompactionId:'item-manual'}});
    }
    async close(){control.closes++;this.emit({type:'exit',code:0,signal:null});}
  }
  return {CodexAppServerInstance:ControlledCodex};
});

const hash=(value:string)=>createHash('sha256').update(value).digest('hex');
function run(mode='normal'){
  control.mode=mode;
  const privateRoot=realpathSync(mkdtempSync('/private/tmp/wy-private-codex-probe-'));
  const state=join(privateRoot,'state'),binary=join(privateRoot,'binary');
  mkdirSync(state,{mode:0o700});writeFileSync(binary,'synthetic executable fixture',{mode:0o700});
  const profileId='fixture-profile',model='fixture-model',effort='high';
  const binding:CodexSubscriptionBinding={schema:1,version:'0.173.0',profileId,scopeDigest:hash('launch'),
    profileScopeDigest:hash('profile'),accountDigest:hash('account'),model,requestedEffort:effort,effectiveEffort:effort,offeringDigest:hash('offering')};
  const resolve=vi.fn(async()=>({driverId:'codex-app-server',executable:{version:binding.version,path:binary},
    stateRoot:state,env:{HOME:state},model,extraArgs:[],compatibility:{governedWorkIsolation:1,extensions:false,source:'login',
      codexSubscriptionBinding:codexSubscriptionContinuationBinding(binding)},codexSubscriptionBinding:binding,assertCurrent:()=>{}} as ResolvedLaunch));
  return {resolve,promise:probeCodexHostOnly({model:{kind:'profile',profileId,model,effort},root:join(privateRoot,'probes'),resolve})};
}
afterEach(()=>{control.opens=[];control.denials=[];control.effects=[];control.closes=0;control.starts=0;});
it('requires paired original compaction, reads and consumes the current contract and resolves the original terminal history on reopen',async()=>{
  const {resolve,promise}=run();
  const evidence=await promise;
  expect(evidence).toMatchObject({driverId:'codex-app-server',automatic:{nativeTurnId:'native-1',nativeCompactionId:'item-auto'},
    manual:{nativeTurnId:'native-manual'},originalExits:[true,true],invalidatedPriorRead:true,effectBeforeCurrentDenied:true});
  expect(control.denials).toEqual([409,409]);
  expect(control.effects).toEqual(['inventory-v1','inventory-v2','inventory-v3']);
  expect(control.opens).toEqual([{resume:undefined,history:undefined},{resume:'native-thread',history:'native-2'}]);
  expect(resolve).toHaveBeenCalledTimes(2);
  expect(control.closes).toBe(2);
});
it('rejects an unrelated native completion and never executes an effect or opens another generation',async()=>{
  await expect(run('wrong-item').promise).rejects.toThrow();
  expect(control.effects).toEqual([]);
  expect(control.starts).toBe(1);
  expect(control.denials).toEqual([409]);
  expect(control.opens).toHaveLength(1);
  expect(control.closes).toBe(1);
});
it('preserves ambiguous original start as unknown and does not replay',async()=>{
  await expect(run('transport-lost').promise).rejects.toThrow('原 Codex 回合的发行结果未核');
  expect(control.starts).toBe(1);
  expect(control.effects).toEqual([]);
  expect(control.closes).toBe(1);
});
