import {describe,it,expect} from 'vitest';
import {compileManagedContext} from './managed-context';
import {FakeAppServer,FakeChild,until} from './test-doubles';
import {CodexAppServerInstance} from './drivers/codex-app-server';
import {observeCodexManagedMcpCatalog} from './codex-managed-mcp-catalog';
import type {DriverEvent,DriverOpenOptions} from './driver';

// Ordinary benign in-memory scripted protocol, no executable, native tool,
// model/provider, App, actual OS process, or actual authorization.
const bridge='wy_fixture_bridge',thread='synthetic-thread',toolNames=['wy_work_context','wy_work_input'];
function row(overrides:Record<string,unknown>={}){
  return {name:bridge,environmentId:null,httpOrigin:null,pluginId:null,authStatus:'unsupported',runtimeStatus:'connected',toolsError:null,
    resources:[],resourceTemplates:[],tools:Object.fromEntries(toolNames.map(name=>[name,{name,inputSchema:{type:'object',properties:{}}}])),...overrides};
}
function options():DriverOpenOptions{
  return {executable:{path:'/synthetic/not-executed',version:'0.173.0'},cwd:'/synthetic',env:{},tier:'ask',readOnly:true,
    model:'synthetic-model',managedEffort:'high',
    managedContext:compileManagedContext({soul:'Synthetic role',scope:'Private fixture only',sop:'Read scope',common:'No effects'}),
    managedMcpTools:toolNames,requiredMcpServers:[bridge],mcpServers:{[bridge]:{command:'/synthetic/bridge-not-executed',args:[]}}};
}
const page=(data:unknown[],nextCursor:string|null=null)=>({data,nextCursor});
function setup(onList:(m:any,s:FakeAppServer,n:number)=>void){
  const child=new FakeChild();
  let lists=0,turns=0;
  const server=new FakeAppServer(child,(m,s)=>{
    switch(m.method){
      case 'initialize': s.reply(m.id,{userAgent:'synthetic'});break;
      case 'config/read':s.reply(m.id,{config:{developer_instructions:null}});break;
      case 'thread/start':s.reply(m.id,{thread:{id:thread},model:'synthetic-model',reasoningEffort:'high'});break;
      case 'mcpServerStatus/list':onList(m,s,++lists);break;
      case 'skills/list':s.reply(m.id,{data:[]});break;
      // This is only an in-memory receipt. A red test shows an unwanted
      // transition in the scripted driver; it does not execute a tool.
      case 'turn/start':{
        const id='synthetic-turn-'+(++turns);
        s.notify('turn/started',{threadId:thread,turn:{id}});
        s.reply(m.id,{turn:{id}});
        break;
      }
      case 'turn/interrupt':
        s.reply(m.id,{});
        s.notify('turn/completed',{threadId:thread,turn:{id:m.params.turnId,status:'interrupted'}});
        break;
    }
  });
  const inst=new CodexAppServerInstance(()=>child.asChild(),50);
  const events:DriverEvent[]=[];inst.on(e=>events.push(e));
  return {inst,server,events};
}
const start=(inst:CodexAppServerInstance,id='ordinary-synthetic-input')=>inst.startTurn({clientInputId:id,text:'Benign synthetic text',tier:'ask',model:'synthetic-model',effort:'high'});
const outcome=<T>(p:Promise<T>)=>p.then(value=>({kind:'accepted' as const,value}), (error:unknown)=>({kind:'refused' as const,code:(error as {code?:string})?.code}));

describe('DEV104 independent managed catalogue invalidation and stop boundaries',()=>{
  it('a normal stop during the clearly unissued before-turn catalogue read must not issue a new turn',async()=>{
    let release=()=>{};
    const f=setup((m,s,n)=>{if(n===1)s.reply(m.id,page([row()]));else release=()=>s.reply(m.id,page([row()]));});
    try{
      await f.inst.open(options());
      const pending=outcome(start(f.inst));
      await until(()=>f.server.calls('mcpServerStatus/list').length===2);
      expect(f.server.calls('turn/start')).toHaveLength(0);
      await f.inst.interrupt();
      release();
      const settled=await pending;
      expect({outcome:settled.kind,issued:f.server.calls('turn/start').length}).toEqual({outcome:'refused',issued:0});
    }finally{await f.inst.close();}
  });
  it('a same-thread explicit connection failure during an incomplete catalogue pagination cannot be treated as fresh readiness',async()=>{
    let release=()=>{};
    const f=setup((m,s,n)=>{
      if(n===1)s.reply(m.id,page([row()]));
      else if(n===2)s.reply(m.id,page([row()],'ordinary-next-page'));
      else release=()=>s.reply(m.id,page([]));
    });
    try{
      await f.inst.open(options());
      const pending=outcome(start(f.inst));
      await until(()=>f.server.calls('mcpServerStatus/list').length===3);
      expect(f.server.calls('turn/start')).toHaveLength(0);
      // Exact pinned native notification method/schema: a normal
      // connection failure for the already observed synthetic host bridge.
      f.server.notify('mcpServer/startupStatus/updated',{threadId:thread,name:bridge,environmentId:null,status:'failed',error:'synthetic connection failure',failureReason:null});
      await until(()=>f.events.some(e=>e.type==='native'&&e.name==='mcpServer/startupStatus/updated'));
      release();
      const settled=await pending;
      expect({outcome:settled.kind,issued:f.server.calls('turn/start').length}).toEqual({outcome:'refused',issued:0});
    }finally{await f.inst.close();}
  });
  it('a simultaneous second ordinary begin remains rejected while the original catalogue observation is pending',async()=>{
    let release=()=>{};
    const f=setup((m,s,n)=>{if(n===1)s.reply(m.id,page([row()]));else release=()=>s.reply(m.id,page([row()]));});
    try{
      await f.inst.open(options());
      const pending=outcome(start(f.inst,'first-synthetic'));
      await until(()=>f.server.calls('mcpServerStatus/list').length===2);
      expect((await outcome(start(f.inst,'second-synthetic'))).kind).toBe('refused');
      expect(f.server.calls('turn/start')).toHaveLength(0);
      release();
      expect((await pending).kind).toBe('accepted');
      expect(f.server.calls('turn/start')).toHaveLength(1);
    }finally{await f.inst.close();}
  });
  it('an explicitly reported empty diagnostic string is not the null success diagnostic',async()=>{
    await expect(observeCodexManagedMcpCatalog(thread,{serverName:bridge,toolNames},async()=>page([row({toolsError:''})]))).rejects.toThrow();
  });
});
