import {randomUUID} from 'node:crypto';
import {ClaudeSdkInstance,type SdkQuery,type SdkQueryFn} from '@main/core/agent/drivers/claude-sdk';
import type {DriverEvent} from '@main/core/agent/driver';
export const CANDIDATE={prompt:'# 优化后的要求\n- 保留原始业务约束。\n- 返回完整结果。',changes:['整理结构','保留实际规则','明确结果']};
export const SDK_USAGE={duration_ms:5432,duration_api_ms:4321,ttft_ms:111,ttft_stream_ms:222,time_to_request_ms:333,usage:{input_tokens:123,output_tokens:45,cache_read_input_tokens:67,cache_creation_input_tokens:89}};
export type Script={gated?:boolean;stream?:boolean;usage?:boolean;candidate?:typeof CANDIDATE;first?:string;second?:string;nativeResult?:Record<string,unknown>;childResult?:boolean};
export type PerfProbe={driver:ClaudeSdkInstance;events:DriverEvent[];inputs:string[];modelSeen:string[];effortSeen:(string|null)[];sdkOptions:any;release:()=>void;interrupts:number;firstEmitted:boolean;done:boolean};
export function perfProbe(script:Script):PerfProbe {
 const probe:PerfProbe={driver:null as any,events:[],inputs:[],modelSeen:[],effortSeen:[],sdkOptions:null,release:()=>{},interrupts:0,firstEmitted:false,done:false};
 let release!:()=>void;const gate=new Promise<void>(r=>{release=r;});probe.release=release;
 const sdk:SdkQueryFn=({prompt,options})=>{
   probe.sdkOptions=options;let done=false,interrupted=false;
   let model=(options as any).model as string|undefined;
   const queue:any[]=[];const waiters:((x:IteratorResult<any>)=>void)[]=[];
   const emit=(m:any)=>{const w=waiters.shift();if(w)w({value:m,done:false});else queue.push(m);};
   const delta=(text:string)=>emit({type:'stream_event',uuid:randomUUID(),event:{type:'content_block_delta',index:0,delta:{type:'text_delta',text}}});
   void(async()=>{
      try{
       for await(const m of prompt){
        if(m.shouldQuery===false){emit({type:'result',subtype:'success',is_error:false,num_turns:0,user_message_uuid:m.uuid,user_message_uuids:[m.uuid]});continue;}
        probe.inputs.push(typeof m.message?.content==='string'?m.message.content:JSON.stringify(m.message?.content));
        if(probe.inputs.length===1)emit({type:'system',subtype:'init',session_id:options.resume??options.sessionId,slash_commands:[],terminal_slash_commands:[],skills:[]});
        if(model)probe.modelSeen.push(model);
        const result=JSON.stringify(script.candidate??CANDIDATE),first=script.first??result.slice(0,Math.floor(result.length/2)),second=script.second??result.slice(first.length);
        if(script.stream){delta(first);probe.firstEmitted=true;}
        if(script.gated)await gate;
        if(script.childResult)emit({type:'result',subtype:'success',is_error:false,parent_tool_use_id:'fixture-child-native-result',num_turns:1,duration_ms:999999,usage:{input_tokens:999999,output_tokens:999999}});
        if(!interrupted){
         if(script.stream)delta(second);
         emit({type:'assistant',uuid:randomUUID(),message:{role:'assistant',content:[{type:'text',text:result}],model}});
        }
        emit({type:'result',subtype:'success',is_error:false,session_id:options.resume??options.sessionId,num_turns:1,...(script.usage?SDK_USAGE:{}),...script.nativeResult});
        probe.done=true;
       }
      }finally{done=true;for(const w of waiters.splice(0))w({value:undefined,done:true});}
   })();
   const q:SdkQuery={
      [Symbol.asyncIterator]:()=>({next:()=>queue.length?Promise.resolve({value:queue.shift(),done:false}):done?Promise.resolve({value:undefined,done:true}):new Promise(r=>waiters.push(r))}),
      interrupt:async()=>{probe.interrupts++;interrupted=true;release();},
      close:()=>{interrupted=true;release();},
      setPermissionMode:async()=>{},
      setModel:async(m?:string)=>{model=m;},
      applyFlagSettings:async(v:any)=>{probe.effortSeen.push(v.effortLevel);},
   };
   return q;
 };
 probe.driver=new ClaudeSdkInstance(async()=>sdk);probe.driver.on(e=>probe.events.push(e));return probe;
}
