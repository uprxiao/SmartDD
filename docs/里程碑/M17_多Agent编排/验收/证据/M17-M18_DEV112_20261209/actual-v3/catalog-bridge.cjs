const fs=require('node:fs'),path=require('node:path'),readline=require('node:readline');
const home=path.join(__dirname,'bridge-home'),state=path.join(__dirname,'bridge-state');
if(process.env.HOME!==home||process.env.CODEX_HOME!==state||process.env.OPENAI_API_KEY||process.env.ANTHROPIC_API_KEY||process.env.GEMINI_API_KEY) process.exit(2);
const tools=[{"name":"wy_work_context","description":"Synthetic directory-only marker; invocations denied.","inputSchema":{"type":"object","properties":{},"required":[],"additionalProperties":false}},{"name":"wy_work_input","description":"Synthetic directory-only source marker; invocations denied.","inputSchema":{"type":"object","properties":{"ref":{"type":"string"}},"required":["ref"],"additionalProperties":false}}];
const file=path.join(__dirname,'catalog-bridge-observations.jsonl');
const emit=kind=>fs.appendFileSync(file,JSON.stringify({kind,pid:process.pid})+'\n',{mode:0o600});
const reply=(id,result)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,result})+'\n');
const error=(id,code,message)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',id,error:{code,message}})+'\n');
emit('start');process.on('exit',()=>emit('closed'));
readline.createInterface({input:process.stdin,crlfDelay:Infinity}).on('line',line=>{
 let m;try{m=JSON.parse(line);}catch{return;}
 if(!Object.hasOwn(m,'id'))return;
 if(m.method==='initialize'){emit('initialize');return reply(m.id,{protocolVersion:m.params?.protocolVersion||'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'willyou-synthetic-directory-only',version:'1'}});}
 if(m.method==='ping')return reply(m.id,{});
 if(m.method==='tools/list'){emit('list');return reply(m.id,{tools});}
 if(m.method==='tools/call'){emit('denied-call');return error(m.id,-32601,'All tool calls denied; directory-only fixture');}
 return error(m.id,-32601,'Directory-only fixture');
});
