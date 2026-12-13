import {createServer} from 'node:http';
import {once} from 'node:events';
import type {AddressInfo} from 'node:net';
import {expect,test} from 'vitest';
import {inspectManagedClaudeRequest,normalizeManagedClaudeRequest,startManagedClaudeRelay} from './claude-managed-relay';

const fixture={
  model:'fixture-opus',output_config:{effort:'high'},system:[{type:'text',text:'Frozen static role'}],
  messages:[
    {role:'user',content:'Exact input'},
    {role:'system',content:[]},
    {role:'assistant',content:[{type:'text',text:'Earlier real answer'},{type:'thinking',thinking:'retained',signature:'fixed'}]},
    {role:'system',content:[{type:'text',text:'Nonempty native material'}]},
    {role:'system',content:[],extra:'unknown metadata must be preserved'},
    {role:'user',content:[{type:'tool_result',tool_use_id:'original',content:'Current actual read'}]},
  ],tools:[{name:'wy_work_context',input_schema:{type:'object'}}],
};
test('only removes the exact empty native system marker; does not modify the assistant history, current input or role',()=>{
  const raw=Buffer.from(JSON.stringify(fixture));
  const normalized=normalizeManagedClaudeRequest(raw);
  expect(normalized.removed).toBe(1);
  expect(JSON.parse(normalized.bytes.toString())).toEqual({...fixture,messages:fixture.messages.filter((_v,i)=>i!==1)});
  const untouched=Buffer.from(JSON.stringify({...fixture,messages:fixture.messages.filter((_v,i)=>i!==1)}));
  expect(normalizeManagedClaudeRequest(untouched)).toEqual({bytes:untouched,removed:0});
  // Do not synthesize system instructions or elide unknown request shapes.
  const noStatic=Buffer.from(JSON.stringify({...fixture,system:undefined}));
  expect(normalizeManagedClaudeRequest(noStatic)).toEqual({bytes:noStatic,removed:0});
});

test('observed native compaction marker with output_config is removed only when the exact requested settings remain at the top level',()=>{
  const same={role:'system',content:[],output_config:{effort:'high'}};
  const conflict={role:'system',content:[],output_config:{effort:'low'}};
  const unknown={role:'system',content:[],output_config:{effort:'high'},other:'retain'};
  const prior={...fixture,messages:[fixture.messages[0],same,conflict,unknown]};
  const result=normalizeManagedClaudeRequest(Buffer.from(JSON.stringify(prior)));
  expect(result.removed).toBe(1);
  expect(JSON.parse(result.bytes.toString())).toEqual({...prior,messages:[prior.messages[0],conflict,unknown]});
});

test('an initial guarded generation preserves the native system note and sends the frozen effort once', () => {
  const user = fixture.messages[0];
  const note = {
    role: 'system',
    content: [{ type: 'text', text: 'Current native instructions', cache_control: { type: 'ephemeral' } }],
  };
  const withEffort = { ...note, output_config: { effort: 'high' } };
  const initial = { ...fixture, messages: [user, withEffort] };
  const raw = Buffer.from(JSON.stringify(initial));
  expect(normalizeManagedClaudeRequest(raw).bytes).toBe(raw);
  expect(normalizeManagedClaudeRequest(raw, 'low').bytes).toBe(raw);
  const normalized = normalizeManagedClaudeRequest(raw, 'high');
  expect(normalized.removed).toBe(0);
  expect(JSON.parse(normalized.bytes.toString())).toEqual({ ...initial, messages: [user, note] });

  for (const differentRequest of [
    { ...initial, messages: [user, { ...withEffort, output_config: { effort: 'low' } }] },
    { ...initial, messages: [user, { ...withEffort, extra: 'unknown metadata' }] },
    { ...initial, messages: [user, withEffort, fixture.messages[2]] },
    { ...initial, output_config: { effort: 'high', format: 'unknown setting' } },
  ]) {
    const bytes = Buffer.from(JSON.stringify(differentRequest));
    expect(normalizeManagedClaudeRequest(bytes, 'high').bytes).toBe(bytes);
  }
});

const managedGuard={model:'fixture-opus',effort:'high',instructions:'Frozen exact role\nOriginal scope',bridgeNames:['wy_fixture']};
const guardedRequest={...fixture,system:[{type:'text',text:'Native preset'},{type:'text',text:managedGuard.instructions}],tools:[
  {name:'mcp__wy_fixture__wy_work_context'},{name:'mcp__wy_fixture__wy_work_input'},{name:'mcp__wy_fixture__wy_work_submit_artifact'}]};
test('managed provider request must contain the complete frozen system text, exact model/effort and only the current host tool scope',()=>{
  const inspect=(v:unknown)=>inspectManagedClaudeRequest(Buffer.from(JSON.stringify(v)),managedGuard);
  expect(inspect(guardedRequest)).toMatchObject({ready:true,roleExact:true,modelMatches:true,effortMatches:true,hostToolsOnly:true,currentEntryPresent:true});
  expect(inspect({...guardedRequest,model:'fallback'})).toMatchObject({ready:false,modelMatches:false});
  expect(inspect({...guardedRequest,output_config:{effort:'low'}})).toMatchObject({ready:false,effortMatches:false});
  expect(inspect({...guardedRequest,system:[{type:'text',text:'Frozen exact role'}],messages:[{role:'user',content:managedGuard.instructions}]})).toMatchObject({ready:false,roleExact:false});
  expect(inspect({...guardedRequest,tools:[...guardedRequest.tools,{name:'Read'}]})).toMatchObject({ready:false,hostToolsOnly:false});
  expect(inspect({...guardedRequest,tools:[...guardedRequest.tools,{name:'mcp__external__wy_work_context'}]})).toMatchObject({ready:false,hostToolsOnly:false});
  expect(inspect({...guardedRequest,tools:[guardedRequest.tools[0]]})).toMatchObject({ready:false,currentEntryPresent:false});
});

test('a native managed drift is stopped at the real transport before any request reaches the configured provider',async()=>{
  let upstreamCalls=0;
  const upstream=createServer((_req,res)=>{upstreamCalls++;res.writeHead(200,{'content-type':'application/json'}).end('{}');});
  upstream.listen(0,'127.0.0.1');await once(upstream,'listening');
  const key='WY-SYNTHETIC-CLAUDE-GUARD',base='http://127.0.0.1:'+(upstream.address() as AddressInfo).port;
  const relay=await startManagedClaudeRelay(base,{ANTHROPIC_AUTH_TOKEN:key},managedGuard);
  const request=(body:unknown)=>fetch(relay.endpoint+'/v1/messages',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify(body),signal:AbortSignal.timeout(2000)});
  try{
    for(const body of [{...guardedRequest,model:'other'},{...guardedRequest,output_config:{effort:'low'}},{...guardedRequest,system:'wrong role'}]){
      const denied=await request(body);expect(denied.status).toBe(403);await denied.text();
    }
    expect(upstreamCalls).toBe(0);
    const good=await request(guardedRequest);expect(good.status).toBe(200);await good.text();
    expect(upstreamCalls).toBe(1);
    expect(relay.diagnostics()).toMatchObject({forwarded:1,rejected:3,requestGuardRejected:3,lastRequest:{ready:true,roleExact:true}});
    expect(JSON.stringify(relay.diagnostics())).not.toContain(managedGuard.instructions);
    expect(JSON.stringify(relay.diagnostics())).not.toContain(key);
  }finally{relay.close();upstream.closeAllConnections();upstream.close();}
});

test('bound native credential and exact message endpoint forward one original request, preserve response and record no secrets',async()=>{
  const received:{path:string|undefined;body:unknown;key:string|undefined}[]=[];
  const upstream=createServer(async(req,res)=>{
    const pieces:Buffer[]=[];for await(const c of req)pieces.push(Buffer.from(c));
    received.push({path:req.url,body:JSON.parse(Buffer.concat(pieces).toString()),key:req.headers.authorization});
    if(req.url?.includes('redirect')){
      res.writeHead(302,{location:'https://unrelated.example.test/never'}).end();return;
    }
    res.writeHead(200,{'content-type':'text/event-stream'});
    res.end('data: {"type":"message_stop"}\n\n');
  });
  upstream.listen(0,'127.0.0.1');await once(upstream,'listening');
  const key='WY-SYNTHETIC-CLAUDE-RELAY',base='http://127.0.0.1:'+(upstream.address() as AddressInfo).port+'/configured';
  const relay=await startManagedClaudeRelay(base,{ANTHROPIC_AUTH_TOKEN:key});
  const native=(path:string,cred=key)=>fetch(relay.endpoint+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+cred},body:JSON.stringify(fixture),redirect:'manual',signal:AbortSignal.timeout(2000)});
  try{
    const denied=await native('/v1/messages','OTHER-SYNTHETIC');expect(denied.status).toBe(401);await denied.text();
    const unknown=await native('/v1/unrelated');expect(unknown.status).toBe(404);await unknown.text();
    const result=await native('/v1/messages?beta=true');expect(result.status).toBe(200);expect(await result.text()).toBe('data: {"type":"message_stop"}\n\n');
    expect(received).toHaveLength(1);expect(received[0]).toEqual({path:'/configured/v1/messages?beta=true',key:'Bearer '+key,body:{...fixture,messages:fixture.messages.filter((_v,i)=>i!==1)}});
    const redirected=await native('/v1/messages?redirect=true');expect(redirected.status).toBe(302);expect(redirected.headers.get('location')).toBeNull();await redirected.text();
    expect(relay.diagnostics()).toMatchObject({forwarded:2,removedEmptySystemMessages:2});
    expect(JSON.stringify(relay.diagnostics())).not.toContain(key);
    expect(received).toHaveLength(2);
  }finally{relay.close();upstream.closeAllConnections();upstream.close();}
});

test('retains the first actual configured generation HTTP status across later failures without storing response text',async()=>{
  let calls=0;const privateText='SYNTHETIC-ONLY-PRIVATE-RESPONSE',key='WY-SYNTHETIC-CLAUDE-STATUS';
  const upstream=createServer((req,res)=>{
    req.resume();req.once('end',()=>{calls++;res.writeHead(calls===1?400:403,{'content-type':'application/json'}).end(JSON.stringify({error:{type:'fixture',message:privateText}}));});
  });
  upstream.listen(0,'127.0.0.1');await once(upstream,'listening');
  const relay=await startManagedClaudeRelay('http://127.0.0.1:'+(upstream.address() as AddressInfo).port,{ANTHROPIC_AUTH_TOKEN:key});
  try{
    for(const status of [400,403]){
      const response=await fetch(relay.endpoint+'/v1/messages',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},
        body:JSON.stringify(fixture),signal:AbortSignal.timeout(2000)});
      expect(response.status).toBe(status);await response.text();
      expect(relay.diagnostics().firstGenerationFailure).toEqual({sequence:1,kind:'http-response',status:400});
    }
    expect(calls).toBe(2);expect(relay.diagnostics().lastGenerationStatus).toBe(403);
    const retained=JSON.stringify(relay.diagnostics());expect(retained).not.toContain(privateText);expect(retained).not.toContain(key);
  }finally{relay.close();upstream.closeAllConnections();upstream.close();}
});

test('exact restricted host scope denies another tool of the same server and missing required generation tool',()=>{
  const exact={...managedGuard,exactTools:['wy_work_context','wy_work_input']};
  const evaluate=(request:unknown,generation=true)=>inspectManagedClaudeRequest(Buffer.from(JSON.stringify(request)),exact,generation);
  const group={...guardedRequest,tools:guardedRequest.tools.slice(0,2)};
  expect(evaluate(group)).toMatchObject({ready:true});
  expect(evaluate({...group,tools:[...group.tools,{name:'mcp__wy_fixture__wy_work_submit_fixture'}]})).toMatchObject({ready:false,hostToolsOnly:false});
  expect(evaluate({...guardedRequest,tools:guardedRequest.tools.slice(0,1)})).toMatchObject({ready:false});
});
