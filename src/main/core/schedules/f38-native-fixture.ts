import { randomUUID } from 'node:crypto';
import { FakeChild, FakeAppServer } from '@main/core/agent/test-doubles';
import { CodexAppServerInstance } from '@main/core/agent/drivers/codex-app-server';
import { ClaudeSdkInstance, type SdkQuery, type SdkQueryFn } from '@main/core/agent/drivers/claude-sdk';
import type { DriverInstance, DriverEvent } from '@main/core/agent/driver';

type Choice = {label:string;description:string};
export const schedulingQuestion = {
  id:'trigger',header:'每日定时触发方式',
  question:'本项目的每日自动运行如何触发？请选择 WillYou 内置定时任务还是使用外部 launchd/cron。',
  options:[{label:'WillYou 内置定时任务',description:'由 WillYou 触发'},{label:'外部 launchd/cron',description:'由外部系统触发'}] as Choice[],
};
export const businessQuestion = {
  id:'forkScope',header:'首次分析范围',
  question:'首次运行是否纳入已有的 Fork 项目？',
  options:[{label:'全部已有 Fork',description:'纳入存量'},{label:'只分析新增 Fork',description:'只看增量'}] as Choice[],
};
export const secretQuestion = {...businessQuestion, id:'secret',header:'秘密输入',question:'请输入合成测试凭据',isSecret:true};
export type Action={kind:'known'|'business'|'mixed'|'secret'|'approval'}|'progress'|'receipt'|'result'|'result-marker'|'marker-only'|'repeat-business'|'candidate'|'candidate2'|'bad-candidate';
export type RealProtocol='claude'|'codex';
export type Probe = { driver:DriverInstance; events:DriverEvent[]; nativeInputs:string[]; hostContexts:string[]; nativeResponses:{kind:string;result:any}[]; interrupts:number; turnCount:number; };
function textOf(p:any):string {return typeof p==='string'?p:Array.isArray(p)?p.map(x=>x?.text??'').join(''):JSON.stringify(p);}
const finalReport='FIXTURE FINAL: read-only analysis produced a local synthetic report.';
const missingReport='FIXTURE INCOMPLETE: missing first-run scope rule; existing evidence preserved.';
const progress='FIXTURE PROGRESS: analysis started.';
export const candidatePrompt='# 合成步骤\n\n1. 完成分析。\n';
export const candidatePrompt2='# 合成步骤\n\n1. 完成分析。\n2. 汇报失败原因。\n';
const candidateText=(action:string)=>action==='candidate'?JSON.stringify({prompt:candidatePrompt,changes:['整理结构']}):action==='candidate2'?JSON.stringify({prompt:candidatePrompt2,changes:['追加汇报规则']}):action==='bad-candidate'?'not a JSON candidate':null;
const questionsFor=(kind:string)=>kind==='mixed'?[schedulingQuestion,businessQuestion]:[kind==='known'?schedulingQuestion:kind==='secret'?secretQuestion:businessQuestion];

function makeCodex(actions:Action[]):Probe {
  const child=new FakeChild();
  const threadId='fixture-'+randomUUID();
  let activeTurn='',step=0,lastKind='',waitingId:string|undefined,stopped=false;
  const probe:Probe={driver:null as any,events:[],nativeInputs:[],hostContexts:[],nativeResponses:[],interrupts:0,turnCount:0};
  function advance(peer:FakeAppServer){
    if(stopped)return;
    const action=actions[step++];
    if(action===undefined){
      peer.notify('turn/completed',{threadId,turn:{id:activeTurn,status:'completed'}});return;
    }
    if(typeof action!=='string'){
      lastKind=action.kind;waitingId='req-'+step;
      const params=action.kind==='approval'?{threadId,turnId:activeTurn,itemId:'approval-fixture',command:'printf fixture',cwd:'/synthetic'}:{threadId,turnId:activeTurn,itemId:'question-fixture',questions:questionsFor(action.kind)};
      peer.request(waitingId,action.kind==='approval'?'item/commandExecution/requestApproval':'item/tool/requestUserInput',params);return;
    }
    if(action==='repeat-business'){
      // Deliberately not advancing to final: a second unresolved native request
      // must not create an infinite wait or an automatic answer.
      step--;lastKind='business';waitingId='repeat-'+randomUUID();
      peer.request(waitingId,'item/tool/requestUserInput',{threadId,turnId:activeTurn,itemId:'repeat-question',questions:[businessQuestion]});return;
    }
    if(action==='receipt'){
      peer.notify('item/completed',{threadId,turnId:activeTurn,item:{id:'fixture-command-'+step,type:'commandExecution',command:'printf fixture',aggregatedOutput:'FIXTURE_TOOL_RECEIPT',status:'completed',exitCode:0}});
    }else{
      const text=action==='progress'?progress:action==='marker-only'?'WILLYOU_SCHEDULE_RESULT: COMPLETED':action==='result-marker'?finalReport+'\nWILLYOU_SCHEDULE_RESULT: COMPLETED':missingReport;
      peer.notify('item/completed',{threadId,turnId:activeTurn,item:{id:'fixture-message-'+step,type:'agentMessage',text,phase:action==='progress'?'commentary':'final'}});
    }
    setImmediate(()=>advance(peer));
  }
  const server=new FakeAppServer(child,(m,peer)=>{
    if(!m.method&&m.id===waitingId){probe.nativeResponses.push({kind:lastKind,result:m.result??m.error});waitingId=undefined;setImmediate(()=>advance(peer));return;}
    if(m.method==='initialize'){peer.reply(m.id,{userAgent:'synthetic-f38'});return;}
    if(m.method==='config/read'){peer.reply(m.id,{config:{developer_instructions:''}});return;}
    if(m.method==='thread/start'||m.method==='thread/resume'){const context=m.params.developerInstructions;if(typeof context==='string')probe.hostContexts.push(context);peer.reply(m.id,{thread:{id:threadId},model:'gpt-fixture'});return;}
    if(m.method==='thread/inject_items'){probe.hostContexts.push(textOf(m.params.items?.flatMap((i:any)=>i.content??[])));peer.reply(m.id,{});return;}
    if(m.method==='turn/start'){
      probe.turnCount++;probe.nativeInputs.push(textOf(m.params.input));activeTurn='turn-'+probe.turnCount;
      peer.notify('turn/started',{threadId,turn:{id:activeTurn}});peer.reply(m.id,{turn:{id:activeTurn}});setImmediate(()=>advance(peer));return;
    }
    if(m.method==='turn/interrupt'){probe.interrupts++;stopped=true;waitingId=undefined;peer.reply(m.id,{});peer.notify('turn/completed',{threadId,turn:{id:activeTurn,status:'interrupted'}});return;}
    if(m.method==='account/read') {peer.reply(m.id,{account:null});return;}
    if(m.method==='model/list'){peer.reply(m.id,{data:[{id:'gpt-fixture',model:'gpt-fixture',displayName:'Fixture',supportedReasoningEfforts:[]}],nextCursor:null});return;}
    if(m.method&&m.id!==undefined)peer.reply(m.id,{});
  });
  probe.driver=new CodexAppServerInstance(()=>child.asChild());
  probe.driver.on(e=>probe.events.push(e));return probe;
}

function makeClaude(actions:Action[]):Probe{
  const probe:Probe={driver:null as any,events:[],nativeInputs:[],hostContexts:[],nativeResponses:[],interrupts:0,turnCount:0};
  const sdk:SdkQueryFn=({prompt,options})=>{
    let done=false,interrupted=false;
    const pendingSignals=new Set<AbortController>();
    const out:any[]=[],waiters:((v:IteratorResult<any>)=>void)[]=[];
    const emit=(m:any)=>{const w=waiters.shift();if(w)w({value:m,done:false});else out.push(m);};
    const ask=async(kind:string)=>{
      const signal=new AbortController();pendingSignals.add(signal);
      try {
        const r=await (options as any).canUseTool(kind==='approval'?'Bash':'AskUserQuestion',kind==='approval'?{command:'printf fixture'}:{questions:questionsFor(kind)},{signal:signal.signal,title:'Fixture native user callback'});
        probe.nativeResponses.push({kind,result:r});return r;
      }finally{pendingSignals.delete(signal);}
    };
    const assistant=(text:string)=>emit({type:'assistant',uuid:randomUUID(),message:{role:'assistant',content:[{type:'text',text}]}});
    void(async()=>{
      try{
        for await(const m of prompt){
          if(m.shouldQuery===false){probe.hostContexts.push(textOf(m.message?.content));emit({type:'result',subtype:'success',is_error:false,num_turns:0,user_message_uuid:m.uuid,user_message_uuids:[m.uuid]});continue;}
          probe.turnCount++;probe.nativeInputs.push(textOf(m.message?.content));
          if(probe.turnCount===1){emit({type:'system',subtype:'init',session_id:options.resume??options.sessionId,slash_commands:[],terminal_slash_commands:[],skills:[]});}
          interrupted=false;
          for(const action of actions){
            if(interrupted)break;
            if(typeof action!=='string'){await ask(action.kind);continue;}
            if(action==='repeat-business'){while(!interrupted){await ask('business');await new Promise(r=>setTimeout(r,5));}break;}
            if(action==='receipt'){
              const id='fixture-tool-'+randomUUID();emit({type:'assistant',uuid:randomUUID(),message:{role:'assistant',content:[{type:'tool_use',id,name:'Bash',input:{command:'printf fixture'}}]}});
              emit({type:'user',uuid:randomUUID(),message:{role:'user',content:[{type:'tool_result',tool_use_id:id,content:'FIXTURE_TOOL_RECEIPT',is_error:false}]}});
            }else assistant(candidateText(action)??(action==='progress'?progress:action==='marker-only'?'WILLYOU_SCHEDULE_RESULT: COMPLETED':action==='result-marker'?finalReport+'\nWILLYOU_SCHEDULE_RESULT: COMPLETED':missingReport));
          }
          emit({type:'result',subtype:'success',is_error:false,session_id:options.resume??options.sessionId});
        }
      }finally{
        done=true;for(const w of waiters.splice(0))w({value:undefined,done:true});
      }
    })();
    const q:SdkQuery={
      [Symbol.asyncIterator]:()=>({next:()=>out.length?Promise.resolve({value:out.shift(),done:false}):done?Promise.resolve({value:undefined,done:true}):new Promise(r=>waiters.push(r))}),
      interrupt:async()=>{probe.interrupts++;interrupted=true;for(const signal of pendingSignals)signal.abort();},setPermissionMode:async()=>{},setModel:async()=>{},applyFlagSettings:async()=>{},close:()=>{interrupted=true;for(const signal of pendingSignals)signal.abort();},
    };
    const system=(options as any).systemPrompt;if(system)probe.hostContexts.push(typeof system==='string'?system:JSON.stringify(system));
    return q;
  };
  probe.driver=new ClaudeSdkInstance(async()=>sdk);probe.driver.on(e=>probe.events.push(e));return probe;
}

export const nativeProbe=(protocol:RealProtocol,actions:Action[]):Probe=>protocol==='claude'?makeClaude(actions):makeCodex(actions);
