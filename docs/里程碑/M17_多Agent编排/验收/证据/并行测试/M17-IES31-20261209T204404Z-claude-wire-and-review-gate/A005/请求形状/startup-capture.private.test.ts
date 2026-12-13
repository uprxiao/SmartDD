import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,realpathSync,mkdirSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {once} from 'node:events';
import {join} from 'node:path';
import {it} from 'vitest';
import {ClaudeSdkInstance} from './drivers/claude-sdk';
import {compileManagedContext} from './managed-context';
import {nativeProbeMcpSource} from '../bots/native-probe-mcp';

const root=realpathSync(process.env.WY_A005_CAPTURE_ROOT!);
assert(/^\/private\/tmp\/willyou-a005-request-shape\.[a-zA-Z0-9]{8}$/.test(root));
const shape=process.env.WY_A005_CAPTURE_MODE;
assert(shape==='qualification-tools'||shape==='preparation-tools');
const mode=shape;
const hash=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex');
const cliRoot=realpathSync(readFileSync('/private/tmp/willyou-m17-full-cd4lle9o/a005-claude-tool-root','utf8').trim());
const cli=realpathSync(join(cliRoot,'claude'));
const official=JSON.parse(readFileSync(join(cliRoot,'install-result.json'),'utf8'));
assert.equal(cli,official.installationPath);assert.equal(hash(readFileSync(cli)),official.executableSha256);
assert.equal(official.version,'2.1.334');
const model='claude-opus-5-5', effort='high' as const;
const capture=join(root,'startup-'+mode);
mkdirSync(capture,{mode:0o700});
const work=join(capture,'work'),home=join(capture,'home');
mkdirSync(work,{mode:0o700});mkdirSync(home,{mode:0o700});
const synthetic='Produce READY and take no actions. This is a private, newly created synthetic request shape comparison.';
const managedContext=compileManagedContext({soul:'Private diagnostic. Follow only the current scoped host contract.',scope:'Read-only local synthetic capture. Do not call tools or use files, shell, network, or other projects.',sop:'Respond READY without tool use.',common:'This is an isolated protocol diagnostic.'});
const key='LOCAL_SYNTHETIC_CAPTURE_NO_REAL_CREDENTIAL';
const resultFile=join(capture,'wire-shape.json');
const toFile=(filename:string,value:unknown)=>writeFileSync(join(capture,filename),JSON.stringify(value,null,2)+'\n',{mode:0o600});
const standalone=String.raw`
const {readFileSync}=require('node:fs');
const rl=require('node:readline').createInterface({input:process.stdin,crlfDelay:Infinity});
const tools=JSON.parse(readFileSync(process.argv[2],'utf8'));
rl.on('line',line=>{
  let m;try{m=JSON.parse(line)}catch{return;}
  if(m.method==='tools/call')process.stderr.write('Unexpected synthetic tool invocation\n');
  if(!Object.hasOwn(m,'id'))return;
  let result;
  if(m.method==='initialize')result={protocolVersion:m.params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'isolated-exact-catalog',version:'1'}};
  else if(m.method==='tools/list')result={tools};
  else if(m.method==='ping')result={};
  else {process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,error:{code:-32601,message:'No operation in capture'}})+'\n');return;}
  process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result})+'\n');
});
`;
const picked=mode==='qualification-tools'?['wy_work_context','wy_work_input','wy_work_submit_fixture']:
  (JSON.parse(readFileSync(join(root,'preparation-tools.json'),'utf8')) as {name:string}[]).map(t=>t.name);
assert(picked.includes('wy_work_context')&&picked.includes('wy_work_input'));
const bridgeName=mode==='qualification-tools'?'wy_native_probe':'wy_02b2501442b7f45d';
const sdkBridge=join(capture,'capture-mcp.cjs');
writeFileSync(sdkBridge,mode==='qualification-tools'?nativeProbeMcpSource:standalone,{mode:0o600});
const paths:string[]=[];
const cliPids:number[]=[];
const eventLog:string[]=[];
let wire:Buffer|null=null;
let flags:string[]=[];
let toolCalls=0;
function sse(res:import('node:http').ServerResponse){
  res.writeHead(200,{'content-type':'text/event-stream'});
  const result=[
    {type:'message_start',message:{id:'msg_dry_run',type:'message',role:'assistant',model,content:[],stop_reason:null,stop_sequence:null,usage:{input_tokens:25,output_tokens:0}}},
    {type:'content_block_start',index:0,content_block:{type:'text',text:''}},
    {type:'content_block_delta',index:0,delta:{type:'text_delta',text:'READY'}},
    {type:'content_block_stop',index:0},
    {type:'message_delta',delta:{stop_reason:'end_turn',stop_sequence:null},usage:{output_tokens:2}},
    {type:'message_stop'},
  ];
  res.end(result.map(event=>`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(''));
}
const loop=createServer(async(req,res)=>{
  const path=new URL(req.url??'/', 'http://127.0.0.1').pathname;
  paths.push(path);
  if(path==='/native-probe'){toolCalls++;res.writeHead(403).end('{}');return;}
  if(path==='/v1/messages/count_tokens'){res.writeHead(200,{'content-type':'application/json'}).end('{"input_tokens":25}');return;}
  if(path!=='/v1/messages'||req.method!=='POST'){res.writeHead(404).end();return;}
  const chunks:Buffer[]=[];let size=0;
  for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;assert(size<1000000);chunks.push(b);}
  const body=Buffer.concat(chunks);
  if(!wire){
    wire=body;
    flags=String(req.headers['anthropic-beta']??'').split(',').map(flag=>flag.trim()).filter(Boolean);
    assert(flags.every(flag=>/^[A-Za-z0-9_.-]{1,120}$/.test(flag)));
    writeFileSync(join(capture,'private-wire-body.json'),body,{mode:0o600,flag:'wx'});
    toFile('private-wire-headers.json',{'anthropic-beta':flags.join(','),'anthropic-version':String(req.headers['anthropic-version']??'')});
  }
  sse(res);
});

it('captures the actual managed CLI request using the selected private MCP catalog and loopback provider only',async()=>{
  loop.listen(0,'127.0.0.1');await once(loop,'listening');
  const port=(loop.address() as AddressInfo).port;
  const driver=new ClaudeSdkInstance();
  const outcome=new Promise<unknown>(resolve=>driver.on(event=>{
    if(event.type==='process')cliPids.push(event.pid);
    if(event.type==='turn.completed')resolve(event);
    if(event.type==='exit')eventLog.push('exit:'+event.code+':'+event.signal);
    if(['turn.started','turn.completed','session','unusable'].includes(event.type))eventLog.push(event.type);
  }));
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    const env={PATH:'/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',HOME:home,USERPROFILE:home,CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:join(root,'tmp'),
      ANTHROPIC_BASE_URL:`http://127.0.0.1:${port}`,ANTHROPIC_API_KEY:key,HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1,localhost',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS:'1',CLAUDE_CODE_ENABLE_TELEMETRY:'0',DISABLE_AUTOUPDATER:'1',DISABLE_TELEMETRY:'1',ENABLE_TOOL_SEARCH:'false'};
    await driver.open({executable:{path:cli,version:official.version},cwd:work,env,model,managedEffort:effort,tier:'ask',readOnly:true,managedContext,settingSources:[],
      mcpServers:{[bridgeName]:{command:process.execPath,args:[sdkBridge,...(mode==='preparation-tools'?[join(root,'preparation-tools.json')]:[])],env:{ELECTRON_RUN_AS_NODE:'1',WY_NATIVE_PROBE_PORT:String(port),WY_NATIVE_PROBE_TOKEN:'LOCAL_SYNTHETIC',ANTHROPIC_AUTH_TOKEN:'',ANTHROPIC_API_KEY:'',OPENAI_API_KEY:'',GEMINI_API_KEY:''}}},
      requiredMcpServers:[bridgeName],managedMcpTools:picked});
    const id=randomUUID();await driver.startTurn({clientInputId:id,text:synthetic,model,effort,tier:'ask'});
    const terminal=await Promise.race([outcome,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('No terminal on private loopback')),20000);})]) as {status:string};
    assert.equal(terminal.status,'completed');
    assert(wire);assert.equal(toolCalls,0);
    const payload=JSON.parse((wire as Buffer).toString('utf8'));
    assert.equal(payload.model,model);assert.equal(payload.output_config.effort,effort);
    assert.equal(payload.tools.length,picked.length);
    const turnControls=payload.messages.flatMap((message:Record<string,unknown>)=>
      message.role==='system'?[{ nonempty:Array.isArray(message.content)&&message.content.length>0,
        hasEffort:Object.hasOwn(message,'output_config') }]:[]);
    toFile('startup-effect.json',{turnControls,topEffort:payload.output_config.effort,
      activeStaticRoleVerified:true,wireSha256:hash(wire),toolCount:picked.length});
    assert.deepEqual(payload.tools.map((tool:{name:string})=>tool.name).sort(),picked.map(name=>`mcp__${bridgeName}__${name}`).sort());
    toFile('wire-shape.json',{mode,actualCliVersion:official.version,cliHash:official.executableSha256,rawDigest:hash(wire),bodyBytes:(wire as Buffer).length,fields:Object.keys(payload).sort(),model,effort,exactToolCount:picked.length,toolNameBytes:payload.tools.map((tool:{name:string})=>tool.name.length),betaCount:flags.length,loopbackOnly:true,toolCalls,paths,terminal:terminal.status,events:eventLog,cliPids});
  } finally {
    if(timer)clearTimeout(timer);
    await driver.close();
    loop.closeAllConnections();await new Promise<void>(resolve=>loop.close(()=>resolve()));
    toFile('cleanup.json',{cliPids,events:eventLog,toolCalls,listenerReleased:true});
  }
},60000);
