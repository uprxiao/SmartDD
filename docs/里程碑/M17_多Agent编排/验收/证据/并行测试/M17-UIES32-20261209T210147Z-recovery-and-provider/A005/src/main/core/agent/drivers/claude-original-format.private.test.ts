import assert from 'node:assert/strict';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {test} from 'vitest';
import {startManagedClaudeRelay} from './claude-managed-relay';

const captured=JSON.parse(readFileSync('/private/tmp/willyou-a005-request-shape.8WuHuIq9/preparation-tools/private-wire-body.json','utf8'));
const [user,systemNote]=captured.messages;
assert.equal(user.role,'user');
assert(typeof user.content==='string'&&user.content.includes('private, newly created synthetic request shape comparison'));
assert.equal(systemNote.role,'system');
assert.equal(systemNote.content.length,1);
assert.equal(systemNote.content[0].type,'text');
assert(systemNote.content[0].text.trim());
assert.deepEqual(systemNote.output_config,captured.output_config);
assert.deepEqual(captured.output_config,{effort:'high'});
assert.equal(captured.tools.length,28);
const bridge='wy_02b2501442b7f45d';
const relevantLine='Private diagnostic. Follow only the current scoped host contract.';
const guard={model:captured.model,effort:captured.output_config.effort,instructions:relevantLine,bridgeNames:[bridge],
  exactTools:captured.tools.map((tool:{name:string})=>tool.name.slice(`mcp__${bridge}__`.length))};
const key='LOCAL_SYNTHETIC_NOT_A_REAL_CREDENTIAL';
const expected={...systemNote};delete expected.output_config;

test('forwards the captured fresh managed generation past the nested effort validation error, preserving the actual instruction and authorization envelope',async()=>{
  const forwarded:{path:string|undefined;body:any}[]=[];
  const upstream=createServer(async(req,res)=>{
    const chunks:Buffer[]=[];
    for await(const chunk of req)chunks.push(Buffer.from(chunk));
    const body=JSON.parse(Buffer.concat(chunks).toString());
    forwarded.push({path:req.url,body});
    if(body.messages[1]?.output_config&&req.url?.startsWith('/v1/messages?')){
      res.writeHead(400,{'content-type':'application/json'});
      res.end(JSON.stringify({error:{message:'messages.1.output_config: Extra inputs are not permitted'}}));
      return;
    }
    res.writeHead(200,{'content-type':'text/event-stream'});
    res.end('data: {"type":"message_stop"}\n\n');
  });
  upstream.listen(0,'127.0.0.1');await once(upstream,'listening');
  const relay=await startManagedClaudeRelay(`http://127.0.0.1:${(upstream.address() as AddressInfo).port}`,{ANTHROPIC_API_KEY:key},guard);
  const send=(body:unknown,path='/v1/messages?beta=true')=>fetch(relay.endpoint+path,{method:'POST',headers:{'x-api-key':key,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(2500)});
  try{
    const response=await send(captured);
    const body=await response.text();
    assert.equal(response.status,200,body);
    assert.match(body,/message_stop/);
    assert.deepEqual(forwarded,[{path:'/v1/messages?beta=true',body:{...captured,messages:[user,expected]}}]);
    for(const item of [
      {...captured,messages:[user,{...systemNote,output_config:{effort:'low'}}]},
      {...captured,messages:[user,{...systemNote,extra:'unknown native metadata'}]},
      {...captured,messages:[user,systemNote,{role:'assistant',content:[{type:'text',text:'A prior reply'}]}]},
      {...captured,messages:[user,{...systemNote,content:[{type:'thinking',thinking:'private',signature:'x'}]}]},
    ]){
      const unchanged=await send(item);
      assert.equal(unchanged.status,400);
      await unchanged.text();
      assert.deepEqual(forwarded.at(-1)?.body,item);
    }
    const counts=await send(captured,'/v1/messages/count_tokens');
    await counts.text();
    assert.deepEqual(forwarded.at(-1)?.body,captured);
    const wrongGuard=await send({...captured,output_config:{effort:'low'}});
    assert.equal(wrongGuard.status,403);
    await wrongGuard.text();
    assert.equal(forwarded.length,6);
  }finally{
    relay.close();upstream.closeAllConnections();await new Promise<void>(resolve=>upstream.close(()=>resolve()));
  }
});
