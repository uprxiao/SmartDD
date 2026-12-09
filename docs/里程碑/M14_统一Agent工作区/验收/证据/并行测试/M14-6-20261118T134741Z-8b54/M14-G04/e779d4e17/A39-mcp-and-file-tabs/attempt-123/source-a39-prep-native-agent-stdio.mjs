import assert from 'node:assert/strict';
import {appendFileSync} from 'node:fs';
import {createInterface} from 'node:readline';

const [log]=process.argv.slice(2);
assert(/^\/private\/tmp\/willyou-m14-stage6\.[A-Za-z0-9]{6}\/g04\/attempt-\d{3}\/(?:runtime-[A-Za-z0-9]+\/)?a39-native-stdio\.jsonl$/.test(log));
const audit=(event,data={})=>appendFileSync(log,JSON.stringify({at:new Date().toISOString(),pid:process.pid,ppid:process.ppid,event,...data})+'\n',{mode:0o600});
const lines=createInterface({input:process.stdin});
const capability='a39_ping';
const marker='A39_NATIVE_AGENT_STDIO_OK';
audit('spawn');
process.once('exit',code=>audit('exit',{code}));
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{audit('signal',{signal});process.exit(0);});
lines.on('close',()=>{audit('transport-close');process.exit(0);});
lines.on('line',line=>{
  try{
    assert(line.length<=65536);
    const req=JSON.parse(line);
    if(!Object.hasOwn(req,'id'))return;
    let result;
    switch(req.method){
      case 'initialize':
        result={protocolVersion:req.params?.protocolVersion??'2024-11-05',capabilities:{tools:{}},
          serverInfo:{name:'A39-local-native-agent-mcp',version:'1.0.0'}};
        break;
      case 'ping':
        result={};
        break;
      case 'tools/list':
        result={tools:[{name:capability,description:'Read the isolated A39 native fixture marker',
          inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true}}]};
        break;
      case 'tools/call':
        assert.equal(req.params?.name,capability);
        assert.deepEqual(req.params?.arguments??{},{});
        result={content:[{type:'text',text:marker}]};
        break;
      default:
        process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:req.id,error:{code:-32601,message:'Unknown method'}})+'\n');return;
    }
    audit('request',{method:req.method,...(req.method==='tools/call'?{tool:capability}:{})});
    process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:req.id,result})+'\n');
  }catch(error){
    audit('malformed-request',{message:String(error.message).slice(0,180)});
    process.exitCode=1;
  }
});
