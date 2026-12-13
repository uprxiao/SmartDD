import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,realpathSync,mkdirSync,writeFileSync,existsSync} from 'node:fs';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {once} from 'node:events';
import {join} from 'node:path';
import {it} from 'vitest';
import {ClaudeSdkInstance} from './drivers/claude-sdk';
import {compileManagedContext} from './managed-context';
import {nativeProbeMcpSource} from '../bots/native-probe-mcp';

const root=realpathSync(process.env.WY_A005_CAPTURE_ROOT!);
assert(/^\/private\/tmp\/willyou-a005-effort-compat\.[a-zA-Z0-9]{8}$/.test(root));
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
const capture=join(root,'live-'+mode);
mkdirSync(capture,{mode:0o700});
const work=join(capture,'work'),home=join(capture,'home');
mkdirSync(work,{mode:0o700});mkdirSync(home,{mode:0o700});
const synthetic='Reply READY and do not call any tool. This is a newly authorized isolated transport diagnostic on synthetic input only.';
const managedContext=compileManagedContext({soul:'Private diagnostic. Follow only the current scoped host contract.',scope:'Read-only local synthetic capture. Do not call tools or use files, shell, network, or other projects.',sop:'Respond READY without tool use.',common:'This is an isolated protocol diagnostic.'});
const key=process.env.WY_A005_REQUEST_TEST_KEY!;
assert(/^sk-[a-zA-Z0-9_-]{20,160}$/.test(key));
const resultFile=join(capture,'wire-shape.json');
const toFile=(filename:string,value:unknown)=>writeFileSync(join(capture,filename),JSON.stringify(value,null,2)+'\n',{mode:0o600});
const standalone=String.raw`
const {readFileSync}=require('node:fs');
const rl=require('node:readline').createInterface({input:process.stdin,crlfDelay:Infinity});
const tools=JSON.parse(readFileSync(process.argv[2],'utf8'));
rl.on('line',line=>{
  let m;try{m=JSON.parse(line)}catch{return;}
  if(m.method==='tools/call') require('node:fs').appendFileSync(process.argv[3],'call\n');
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
const cliPids:number[]=[];
const eventLog:string[]=[];
type Diagnostic={forwarded:number;firstGenerationFailure:unknown;lastGenerationStatus:number;lastGenerationRequest:unknown};
const observed:Diagnostic[]=[];
const modelReported=new Set<string>();
const toolLog=join(capture,'unexpected-tools.log');

it('exercises a new actual native first generation with the exact preparation catalog and real authorized relay',async()=>{
  const driver=new ClaudeSdkInstance();
  const outcome=new Promise<{status:string;error?:string}>(resolve=>driver.on(event=>{
    if(event.type==='process')cliPids.push(event.pid);
    if(event.type==='turn.completed')resolve(event);
    if(event.type==='exit')eventLog.push('exit:'+event.code+':'+event.signal);
    if(['turn.started','turn.completed','session','unusable'].includes(event.type))eventLog.push(event.type);
    if(event.type==='native'&&event.name==='host/managed-claude-provider-relay'){
      const payload=event.payload as Diagnostic;
      observed.push({forwarded:payload.forwarded,firstGenerationFailure:payload.firstGenerationFailure,
        lastGenerationStatus:payload.lastGenerationStatus,lastGenerationRequest:payload.lastGenerationRequest});
    }
    if(event.type==='item.completed'&&event.itemType==='assistant'){
      const reported=(event.payload as {model?:unknown}).model;
      if(typeof reported==='string'&&/^[a-zA-Z0-9._-]{1,90}$/.test(reported))modelReported.add(reported);
    }
  }));
  let timer:ReturnType<typeof setTimeout>|undefined;
  let status:string|undefined;
  try{
    const env={PATH:'/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',HOME:home,USERPROFILE:home,
      CLAUDE_CONFIG_DIR:join(home,'.claude'),TMPDIR:join(root,'tmp'),ANTHROPIC_BASE_URL:'https://authorized-relay.invalid',ANTHROPIC_API_KEY:key,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS:'1',CLAUDE_CODE_ENABLE_TELEMETRY:'0',
      DISABLE_AUTOUPDATER:'1',DISABLE_TELEMETRY:'1',ENABLE_TOOL_SEARCH:'false'};
    assert(mode==='preparation-tools');
    await driver.open({executable:{path:cli,version:official.version},cwd:work,env,model,managedEffort:effort,tier:'ask',readOnly:true,managedContext,settingSources:[],
      mcpServers:{[bridgeName]:{command:process.execPath,args:[sdkBridge,join(root,'preparation-tools.json'),toolLog],
        env:{ELECTRON_RUN_AS_NODE:'1',ANTHROPIC_AUTH_TOKEN:'',ANTHROPIC_API_KEY:'',OPENAI_API_KEY:'',GEMINI_API_KEY:''}}},
      requiredMcpServers:[bridgeName],managedMcpTools:picked});
    const id=randomUUID();await driver.startTurn({clientInputId:id,text:synthetic,model,effort,tier:'ask'});
    const terminal=await Promise.race([outcome,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('No terminal in the actual native turn interval')),55000);})]);
    status=terminal.status;
    const known=['extra inputs','messages.1.output_config','malformed input','thinking','ValidationException','Bedrock'];
    toFile('authorized-native-result.json',{actualCliVersion:official.version,cliHash:hash(readFileSync(cli)),mode,model,effort,
      toolCount:picked.length,status,events:eventLog,cliPids,reportedModel:[...modelReported],observed,
      knownFailureTerms:known.filter(term=>(terminal.error??'').toLowerCase().includes(term.toLowerCase())),unexpectedToolRequest:existsSync(toolLog)});
    assert.equal(terminal.status,'completed');
    assert.equal(existsSync(toolLog),false);
    assert.deepEqual([...modelReported],[model]);
    assert(observed.some(row=>row.lastGenerationStatus===200));
  } finally {
    if(timer)clearTimeout(timer);
    await driver.close();
    toFile('authorized-native-closure.json',{status,cliPids,events:eventLog,exclusiveDriverClosed:true});
  }
},75000);
