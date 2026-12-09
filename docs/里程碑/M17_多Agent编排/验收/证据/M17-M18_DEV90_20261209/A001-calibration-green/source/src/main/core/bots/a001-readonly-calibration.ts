import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {spawn,spawnSync,type ChildProcess} from 'node:child_process';
import {existsSync,lstatSync,mkdirSync,realpathSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {acquireBusinessHostOwnership} from '../../db/database-access-gate';
import {registerBusinessHostEpoch} from '../../db/business-host-ownership';
import {openManagedDatabase} from '../../db/managed-client';
import {MacProcessIdentityReader,type ProcessIdentity} from '../applications/process-identity';
import {AgentService} from '../ai/agent-service';
import {ProviderService} from '../ai/provider-service';
import {SecretsStore} from '../../secrets';
import {providerModelSchema} from '@shared/ai-agents';
import {publicLocalMagpie} from '@shared/ai-provider-presets';
import {resolveProfileLaunch} from '../agent/profile-launch';
import {materializeAgentPlan} from '../ai/agent-launch-files';
import {CodexAppServerInstance} from '../agent/drivers/codex-app-server';
import type {DriverEvent} from '../agent/driver';
const ROOT=realpathSync(process.env.A001_READONLY_CALIBRATION_ROOT??'/not-a-fixture');
assert(/^\/private\/tmp\/willyou-a001-readonly-calibration\.[A-Za-z0-9]+$/.test(ROOT));
const HOME=join(ROOT,'home'),TMP=join(ROOT,'tmp'),E=join(ROOT,'evidence'),CWD=join(ROOT,'project'),DATA=join(ROOT,'userData'),DB=join(DATA,'smartdd.db');
assert.equal(process.env.HOME,HOME);assert.equal(process.env.TMPDIR,TMP);assert.equal(realpathSync(CWD),CWD);assert(!existsSync(DATA));assert.equal(process.env.ELECTRON_RUN_AS_NODE,'1');
assert.equal(realpathSync(HOME),HOME);assert.equal(realpathSync(TMP),TMP);
const sha=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const put=(f:string,v:unknown)=>writeFileSync(join(E,f+'.json'),JSON.stringify(v,null,2)+'\n',{mode:0o600});
const probe=JSON.parse(readFileSync(join(E,'source-tool-proof.json'),'utf8'));
assert.equal(sha(readFileSync(join(E,'willyou-process-identity'))),probe.helperSHA);const reader=new MacProcessIdentityReader(join(E,'willyou-process-identity'));
const model='a001-readonly-environment-fixed',endpoint='http://127.0.0.1:3425/v1',input='A001 very small independent local calibration. Two paper boxes. Return only A001_READONLY_ENV_OK. Do not use any tool, command, file, network, application, credential or delegation.',answer='A001_READONLY_ENV_OK';
const now=new Date();const dt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Singapore',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);const get=(x:string)=>dt.find(y=>y.type===x)?.value;const date=get('year')+'-'+get('month')+'-'+get('day');
const head='<environment_context>\n  <cwd>'+CWD+'</cwd>\n  <shell>zsh</shell>\n  <current_date>'+date+'</current_date>\n  <timezone>Asia/Singapore</timezone>\n  ';
const ro='<permission_profile type="managed"><file_system type="restricted"><entry access="read"><special>:root</special></entry></file_system></permission_profile>';
const exactKnownReadonlyForms=[head+'<filesystem><workspace_roots><root>'+CWD+'</root></workspace_roots>'+ro+'</filesystem>\n</environment_context>',head+'<filesystem>'+ro+'</filesystem>\n</environment_context>'];
const ownFile=join(CWD,'owned.txt');assert.equal(sha(readFileSync(ownFile)),probe.ownedFileSHA);
const portVacant=()=>{const r=spawnSync('/usr/sbin/lsof',['-nP','-iTCP:3425','-sTCP:LISTEN'],{encoding:'utf8',timeout:4000});return{exit:r.status,empty:r.status===1&&!r.error&&!r.signal&&!r.stdout.trim()&&!r.stderr.trim()};};
function failUnless(x:unknown,c:string):asserts x{if(!x)throw Error(c);}
const report:any={kind:'actual-independent-private-native-readonly-fixed-text',root:ROOT,cwd:CWD,date,version:'0.173.0',wrapperSHA256:probe.toolWrapperSHA,sourceManifestSHA:probe.manifestSHA,sourceCount:363,preparation:'Production ordinary ProviderService/resolveProfileLaunch/CodexAppServerInstance, not Bot qualification/App/managed task.',noExternal:true,noCredential:true,noToolCalls:true,readOnly:true,networkAccess:false,providerTraffic:0,cipherTraffic:0,listener:null,native:null,trace:[],actualNative:false,actualOriginalTurnCompleted:false,closed:false};
const save=()=>put('calibration-progress',report);
const errorCode=(e:unknown)=>{const s=e instanceof Error?e.message:'';return /^[a-z][a-z0-9-]{2,80}$/.test(s)?s:'calibration-invariant-failed';};
let poison:string|null=null,consumed=false,busy=false,armed=false,envText:string|undefined;
const sockets=new Set<any>();
const server=createServer(async(req,res)=>{
 try{
  failUnless(!poison&&req.socket.remoteAddress==='127.0.0.1'&&req.socket.localAddress==='127.0.0.1'&&req.headers.host==='127.0.0.1:3425'&&req.headers.authorization==='Bearer magpie-codex','unknown-local-peer');
  if(req.method==='GET'&&req.url==='/v1/models'){
   failUnless((report.modelReads??0)<2,'unexpected-model-catalogue-repeat');report.modelReads=(report.modelReads??0)+1;save();res.writeHead(200,{'content-type':'application/json','connection':'close'});res.end(JSON.stringify({object:'list',data:[{id:model,object:'model',owned_by:'local-fixed-fixture'}]}));return;
  }
  failUnless(req.method==='POST'&&req.url==='/v1/responses'&&armed&&!consumed&&!busy,'unarmed-or-repeated-response');
  busy=true;let size=0;const chunks:Buffer[]=[];for await(const x of req){size+=x.length;failUnless(size<=3_000_000,'bounded-body-too-large');chunks.push(Buffer.from(x));}
  const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  failUnless(b?.model===model&&b.stream===true&&b.previous_response_id==null&&b.conversation==null&&b.conversation_id==null&&(!b.tool_choice||['auto','none'].includes(b.tool_choice))&&Array.isArray(b.input)&&b.input.length<=16&&Array.isArray(b.tools??[])&&(b.tools??[]).length<=200,'unexpected-local-body');
  const users:string[]=[];for(const m of b.input){
   if(m?.role==='user'){
    failUnless(m.type==='message'&&Array.isArray(m.content)&&m.content.length===1&&m.content[0]?.type==='input_text'&&typeof m.content[0].text==='string'&&Object.keys(m.content[0]).length===2,'unverified-user-envelope');users.push(m.content[0].text);
   }else{
    failUnless(['system','developer'].includes(m?.role)&&['message',undefined].includes(m?.type)&&(typeof m.content==='string'||Array.isArray(m.content)&&m.content.every((a:any)=>a&&['input_text','text'].includes(a.type)&&typeof a.text==='string')),'unexpected-nonuser-envelope');
   }
  }
  failUnless(users.length===2&&users[1]===input,'unexpected-exact-calibration-head');
  // Store only the safe known metadata. Any unknown envelope or extra content
  // is denied without retaining developer/raw JSON or unrecognized paths.
  failUnless(exactKnownReadonlyForms.includes(users[0]),'unverified-readonly-environment-shape');
  envText=users[0];report.environment=envText;report.envSHA256=sha(envText);report.providerTraffic++;consumed=true;armed=false;
  const id='resp_'+randomUUID(),common={id,object:'response',created_at:Math.floor(Date.now()/1000),model},part={type:'output_text',text:answer,annotations:[]},item={id:'msg_'+id,type:'message',role:'assistant',status:'completed',content:[part]},usage={input_tokens:1,output_tokens:1,total_tokens:2,input_tokens_details:{cached_tokens:0},output_tokens_details:{reasoning_tokens:0}};
  const events=[['response.created',{response:{...common,status:'in_progress',output:[]}}],['response.output_item.added',{output_index:0,item:{...item,status:'in_progress',content:[]}}],['response.content_part.added',{item_id:item.id,output_index:0,content_index:0,part:{...part,text:''}}],['response.output_text.delta',{item_id:item.id,output_index:0,content_index:0,delta:answer}],['response.output_text.done',{item_id:item.id,output_index:0,content_index:0,text:answer}],['response.content_part.done',{item_id:item.id,output_index:0,content_index:0,part}],['response.output_item.done',{output_index:0,item}],['response.completed',{response:{...common,status:'completed',output:[item],usage}}]] as const;
  report.trace.push({stage:'one-actual-native-readonly-request',headSHA256:sha(input),envSHA256:sha(envText),exactOwnedCwd:CWD,advertisedToolCount:(b.tools??[]).length,outputToolCount:0,bodyBytes:size,reply:answer,consumedBeforeResponse:true});save();
  res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache','connection':'close'});for(const [t,v] of events)res.write('event: '+t+'\ndata: '+JSON.stringify({type:t,...v})+'\n\n');res.end();report.responseCompleted=true;save();
 }catch(e){poison=poison??errorCode(e);report.rejected=poison;save();if(!res.headersSent)res.writeHead(400,{'content-type':'application/json','connection':'close'});res.end(JSON.stringify({error:{type:'invalid_request_error',message:'exact private fixed calibration refused'}}));}finally{busy=false;}
});
server.headersTimeout=8000;server.requestTimeout=15000;server.keepAliveTimeout=1000;
server.on('connection',s=>{sockets.add(s);s.on('error',()=>{});s.on('close',()=>sockets.delete(s));});
server.on('connect',(_r,s)=>{poison='proxy-forbidden';report.rejected=poison;save();s.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');});
server.on('upgrade',(_r,s)=>{poison='upgrade-forbidden';report.rejected=poison;save();s.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');});
async function main(){
 let client:Awaited<ReturnType<typeof openManagedDatabase>>|undefined,gate:Awaited<ReturnType<typeof acquireBusinessHostOwnership>>|undefined;
 let driver:CodexAppServerInstance|undefined,owned:ChildProcess|undefined,identity:ProcessIdentity|undefined,exitEvent:any,complete=false,actualTurnId:string|undefined;
 const events:any[]=[];const eventTypes:Record<string,number>={};let itemCompleted=false,turnCompleted=false,childExit:any,childClosed:any,closeObserved=false;
 const wait=async(fn:()=>unknown,ms:number)=>{const end=Date.now()+ms;while(Date.now()<end){if(poison)throw Error(poison);if(fn())return;await new Promise(r=>setTimeout(r,25));}throw Error('calibration-observation-timeout');};
 try{
  report.portBefore=portVacant();failUnless(report.portBefore.empty,'port-not-vacant');mkdirSync(DATA,{mode:0o700});gate=await acquireBusinessHostOwnership(DATA,{timeoutMs:1200});client=await openManagedDatabase(DB,{processes:reader});
  const own=reader.read(process.pid);assert(own);registerBusinessHostEpoch(client.sqlite,gate,{instanceId:randomUUID(),...own},reader);
  const secrets=new SecretsStore(client.db,{isAvailable:()=>false,encrypt(){report.cipherTraffic++;throw Error('no-credentials');},decrypt(){report.cipherTraffic++;throw Error('no-credentials');}});
  const agents=new AgentService(client.db,secrets),providers=new ProviderService(client.db,secrets,agents,{fetch:async()=>{report.productProviderFetch=(report.productProviderFetch??0)+1;throw Error('no-provider-fetch');}});
  const exe='/Users/liubu/.local/bin/codex';assert.equal(realpathSync(exe),probe.wrapperRealpath);assert.equal(sha(readFileSync(realpathSync(exe))),probe.toolWrapperSHA);
  agents.recordTool({id:'tool-codex',kind:'codex',executable:exe,customPath:exe,version:'0.173.0',installed:true,login:'none'});
  const metadata=providerModelSchema.parse({id:model,name:'A001 fixed readonly metadata calibration',contextWindow:32768,offline:false,availability:{codex:'untested',claude:'untested'},codex:{reasoningLevels:['medium'],defaultReasoning:'medium',inputModalities:['text'],supportVerbosity:false}});
  const provider=providers.save({name:'A001 independent keyless local calibration',preset:'magpie',endpoints:{responses:endpoint},authType:'bearer',key:null,models:[metadata],recommended:{codex:model}});
  assert(publicLocalMagpie(provider.preset,provider.endpoints));assert.deepEqual(provider.endpoints,{responses:endpoint});
  const config=agents.saveConfig({name:'A001 independent readonly calibration',toolId:'tool-codex',source:'provider',providerId:provider.id,models:[model],defaultModel:model,homeVisible:true});assert(config.available);
  const tool=agents.tools()[0],conn=providers.runtimeConnection(provider.id,'codex');assert.equal(conn.target.key,'magpie-codex');assert.deepEqual(conn.target.endpoints,{responses:endpoint});
  const launch=resolveProfileLaunch({config,tool,provider,key:conn.target.key,cwd:CWD,userData:DATA,runId:randomUUID(),baseEnv:{HOME,USER:'isolated-a001-calibration',TMPDIR:TMP,PATH:'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin',SHELL:'/bin/zsh',GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_TERMINAL_PROMPT:'0'},model,carryExtensions:false});
  assert.equal(launch.driverId,'codex-app-server');assert.equal(launch.command,exe);assert.equal(launch.model,model);assert.equal(launch.compatibility.extensions,false);assert(launch.stateRoot.startsWith(DATA+'/agents/codex/'));assert.equal(launch.env.OPENAI_API_KEY,'magpie-codex');assert.equal(launch.env.CODEX_HOME,launch.stateRoot);assert.equal(launch.env.HOME,join(launch.stateRoot,'home'));assert.equal(launch.env.TMPDIR,TMP);assert(!Object.keys(launch.env).some(k=>/PROXY|TOKEN|PASSWORD|SECRET|SSH_AUTH_SOCK/.test(k)));
  materializeAgentPlan(launch.plan,DATA,CWD);assert.equal(realpathSync(launch.stateRoot),launch.stateRoot);assert.equal(realpathSync(launch.env.HOME),launch.env.HOME);
  assert(launch.extraArgs.some(a=>a.includes(endpoint))&&launch.extraArgs.includes('analytics.enabled=false')&&!launch.extraArgs.some(a=>/dangerously|bypass|full-access/.test(a)));
  report.profile={profileId:config.id,providerId:provider.id,model,modelAvailability:metadata.availability,cwd:CWD,stateRoot:launch.stateRoot,actualLogin:'none',publicLocalKeyless:true,compatibilityExtensions:false};save();
  report.secondPortBefore=portVacant();save();failUnless(report.secondPortBefore.empty,'second-port-not-vacant');report.stage='immediately-before-exact-loopback-bind';save();await new Promise<void>((ok,no)=>{server.once('error',e=>{const code=(e as NodeJS.ErrnoException).code,syscall=(e as NodeJS.ErrnoException).syscall;report.listenerError={code:typeof code==='string'&&/^E[A-Z0-9_]{1,20}$/.test(code)?code:'not-reported',syscall:typeof syscall==='string'&&/^[a-z]{2,16}$/.test(syscall)?syscall:'not-reported'};save();no(e);});server.listen({host:'127.0.0.1',port:3425,exclusive:true},ok);});report.stage='exact-loopback-bound';
  const ad=server.address() as any;assert.equal(ad?.address,'127.0.0.1');assert.equal(ad?.port,3425);report.listener={address:ad.address,port:ad.port,owner:own};save();
  driver=new CodexAppServerInstance((command,args,o)=>{
   assert.equal(command,probe.wrapperRealpath);assert.equal(o.cwd,CWD);assert.equal(o.env.HOME,launch.env.HOME);assert.equal(o.env.CODEX_HOME,launch.stateRoot);assert.equal(o.env.OPENAI_API_KEY,'magpie-codex');
   assert.deepEqual(args,['app-server',...launch.extraArgs,'-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false']);
   assert(!owned);
   owned=spawn(command,args,{...o,detached:true,stdio:['pipe','pipe','pipe']});
   owned.on('exit',(code,signal)=>{childExit={code,signal};});owned.on('close',(code,signal)=>{childClosed={code,signal};closeObserved=true;});
   return owned;
  });
  driver.on((e:DriverEvent)=>{
   eventTypes[e.type]=(eventTypes[e.type]??0)+1;
   if(e.type==='process'){const p=reader.read(e.pid);if(!p){poison='exact-native-birth-unavailable';return;}identity=p;report.native={rootProcess:p,actualOwnedGroup:reader.ownedGroup(p)};save();}
   else if(e.type==='turn.started'){actualTurnId=e.nativeTurnId;events.push({type:e.type,nativeTurnId:e.nativeTurnId,clientInputId:e.clientInputId});}
   else if(e.type==='turn.completed'){events.push({type:e.type,nativeTurnId:e.nativeTurnId,status:e.status});turnCompleted=e.status==='completed';if(!turnCompleted)poison='native-turn-not-completed';}
   else if(e.type==='item.completed'){const v=e as any;events.push({type:e.type,nativeTurnId:v.nativeTurnId,itemType:v.itemType,textSHA256:v.itemType==='agentMessage'&&typeof v.payload?.text==='string'?sha(v.payload.text):null});if(v.itemType==='agentMessage'&&v.payload?.text===answer)itemCompleted=true;else if(v.itemType==='userMessage'&&Array.isArray(v.payload?.content)&&v.payload.content.length===1&&v.payload.content[0]?.type==='text'&&v.payload.content[0]?.text===input){report.actualNativeUserItem=true;}else poison='unexpected-native-completed-item';}
   else if(e.type==='request'||e.type==='activity'||e.type==='unusable')poison='unexpected-native-activity-or-approval';
   else if(e.type==='exit'){exitEvent={code:e.code,signal:e.signal};}
  });
  const opened=await driver.open({executable:{path:probe.wrapperRealpath,version:'0.173.0'},cwd:CWD,env:launch.env,tier:'ask',readOnly:true,extraArgs:launch.extraArgs,model});
  assert(opened.confirmed&&opened.nativeId&&identity&&owned?.pid===identity.pid);assert(!poison);report.actualNative=true;report.nativeSessionId=opened.nativeId;report.defaultModel=opened.defaultModel??null;
  // The only real model turn: exact fixed private prompt, actual ordinary read-only driver.
  const clientInputId=randomUUID();armed=true;report.armed={clientInputId,promptSHA256:sha(input)};save();
  const receipt=await driver.startTurn({clientInputId,text:input,model,effort:'medium',tier:'ask'});report.turnReceipt=receipt;
  await wait(()=>turnCompleted&&itemCompleted&&consumed&&report.responseCompleted&&actualTurnId,45000);
  assert.equal(receipt.nativeTurnId,actualTurnId);assert.equal(report.providerTraffic,1);assert(envText&&!poison);report.actualOriginalTurnCompleted=true;report.events=events;report.eventTypes=eventTypes;complete=true;
 }catch(e){report.error=errorCode(e);report.stageAtFailure=report.stage??'before-listen';report.eventTypes=eventTypes;report.events=events;save();throw e;}
 finally{
  armed=false;try{await driver?.close();}catch{report.closeError='driver-close-failed';}
  if(owned&&!closeObserved){const end=Date.now()+4000;while(!closeObserved&&Date.now()<end)await new Promise(r=>setTimeout(r,25));}
  if(server.listening){server.closeAllConnections();for(const s of sockets)s.destroy();await new Promise<void>(r=>server.close(()=>r()));}
  report.portAfter=portVacant();report.listenerClosed=!server.listening;report.driverExit=exitEvent??null;report.directChildExit=childExit??null;report.directChildClose=childClosed??null;report.ownerEnd=identity?{identity,state:reader.state(identity),group:reader.ownedGroup(identity)}:null;
  if(client){report.safety={secrets:Number(client.sqlite.prepare('SELECT count(*) FROM app_secrets').pluck().get()),formalRuns:Number(client.sqlite.prepare('SELECT count(*) FROM bot_work_runs').pluck().get()),businessTasks:Number(client.sqlite.prepare('SELECT count(*) FROM agent_tasks').pluck().get()),integrity:client.sqlite.pragma('quick_check',{simple:true})};client.close();}
  gate?.release();report.closed=Boolean(complete&&report.portAfter.empty&&report.listenerClosed&&exitEvent?.code===0&&!exitEvent?.signal&&childExit?.code===0&&!childExit?.signal&&childClosed?.code===0&&!childClosed?.signal&&report.ownerEnd?.state==='stopped'&&report.ownerEnd?.group?.state==='stopped'&&report.ownerEnd.group.processes.length===0&&report.safety?.secrets===0&&report.safety?.formalRuns===0&&report.safety?.businessTasks===0&&report.cipherTraffic===0&&!report.productProviderFetch&&sha(readFileSync(ownFile))===probe.ownedFileSHA);
  report.directExit=report.closed?0:childExit?.code??null;report.ownedFileUnchanged=sha(readFileSync(ownFile))===probe.ownedFileSHA;report.finishedAt=new Date().toISOString();save();
 }
 assert(report.closed,'calibration did not have full independent normal closure');put('calibration-actual-result',report);
}
void main().catch(e=>{report.failure=errorCode(e);save();process.stderr.write('A001 readonly calibration stopped: '+report.failure+'\n');process.exitCode=1;});
