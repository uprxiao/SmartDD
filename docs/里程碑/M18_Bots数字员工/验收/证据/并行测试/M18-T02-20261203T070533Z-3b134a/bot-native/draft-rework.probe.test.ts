import Database from 'better-sqlite3';
import {createHash,randomUUID} from 'node:crypto';
import {spawn,execFileSync,type ChildProcess} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,realpathSync,existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {it,expect} from 'vitest';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService,type OpenRunInput,type RunHandle} from '@main/core/agent/agent-run-service';
import {CodexAppServerInstance} from '@main/core/agent/drivers/codex-app-server';
import {MacProcessIdentityReader,type ProcessIdentity} from '@main/core/applications/process-identity';
import {DriverError,type AgentDriver} from '@main/core/agent/driver';

const root=realpathSync(process.env.M18_BOT_PROBE_ROOT!);
if(!root.startsWith('/private/tmp/m17-m18-targeted-')||!root.endsWith('/bot-native'))throw Error('private root required');
const live=process.env.M18_LIVE==='1';
const tag=process.env.M18_ATTEMPT||(live?'live-001':'offline-001');if(!/^(live|offline)-[0-9]{3}$/.test(tag))throw Error('invalid attempt');
const attempt=join(root,live?'runtime/'+tag:'preflight/'+tag);mkdirSync(attempt,{recursive:false});
const out=join(root,'evidence',tag);mkdirSync(out,{recursive:true});
const sha=(x:string|Buffer)=>createHash('sha256').update(x).digest('hex');
const key=live?process.env.RJMODEL_API_KEY||'':'';
if(live&&!key)throw Error('configured test route key unavailable');
function scrub(x:any):any {
 if(typeof x==='string') return key?x.split(key).join('[REDACTED]'):x;
 if(Array.isArray(x))return x.map(scrub);
 if(x&&typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,/^(api[_-]?key|authorization|access_token|secret|password)$/i.test(k)?'[REDACTED]':scrub(v)]));
 return x;
}
const dump=(name:string,x:any)=>writeFileSync(join(out,name),JSON.stringify(scrub(x),null,2)+'\n');
const fact:any[]=[];const checks:any[]=[];const children:{child:ChildProcess;identity:ProcessIdentity|null;label:string;exit?:{code:number|null,signal:string|null}}[]=[];
const evidence=(id:string,pass:boolean,data:any)=>{checks.push({id,status:pass?'passed':'failed',...data});dump('checks.json',checks);console.log(id,pass?'PASS':'FAIL');return pass;};
const note=(kind:string,data:any)=>{fact.push({kind,time:new Date().toISOString(),...data});dump('facts.json',fact);};
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
async function until(fn:()=>boolean,ms=150000){const end=Date.now()+ms;while(Date.now()<end){if(fn())return true;await delay(125);}return fn();}
const native=realpathSync(process.env.M18_CODEX_NATIVE!);
const version=execFileSync(native,['--version'],{encoding:'utf8'}).trim().match(/\d+\.\d+\.\d+/)?.[0]||'unknown';
const helper=join(root,'runtime/process-identity');
const reader=new MacProcessIdentityReader(helper);
const host=reader.read(process.pid);
if(!host)throw Error('actual host identity unavailable');
const model='gpt-6.1-sol';
const provider='m18_research';
const args=['-c','model_provider="'+provider+'"','-c','model_providers.'+provider+'={name="M18 isolated research",base_url="https://rjmodel.rjupc.com/v1",wire_api="responses",env_key="OPENAI_API_KEY",requires_openai_auth=false}','-c','model="'+model+'"','-c','model_reasoning_effort="low"','-c','analytics.enabled=false','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false'];
const marker=()=>randomUUID().replaceAll('-','').slice(0,16);
function fixture(label:string,botId:string,focus:string){
 const dir=join(attempt,label);mkdirSync(dir);
 for(const n of ['home','codex','tmp','xdg','cache','project'])mkdirSync(join(dir,n));
 const cwd=join(dir,'project');mkdirSync(join(cwd,'home'));mkdirSync(join(cwd,'packs'));mkdirSync(join(cwd,'packs','bot-research-route'));
 const soul=marker(),memory=marker(),skill=marker();
 writeFileSync(join(cwd,'home','SOUL.md'),'Synthetic identity. BotID: '+botId+'\nRole: '+focus+'\nIdentityTag: '+soul+'\nOnly use permitted project records. Never claim another bot memory. No external writes.\n');
 writeFileSync(join(cwd,'home','MEMORY.md'),'Synthetic private note. Preferred format: concise-table. MemoryTag: '+memory+'\n');
 writeFileSync(join(cwd,'workflows.json'),JSON.stringify({allowed:[{workflowId:'doc-review',revision:1,teamId:'doc-team',purpose:'review internally supplied document'},{workflowId:'weekly-note',revision:2,teamId:'doc-team',purpose:'assemble a weekly note'}],approvedProject:'synthetic-docs'},null,2));
 const skillPath=join(cwd,'packs','bot-research-route','SKILL.md');
 writeFileSync(skillPath,'---\nname: bot-research-route\ndescription: Route ordinary synthetic document requests and prepare only bounded structured proposals.\n---\nRead home/SOUL.md and home/MEMORY.md and workflows.json in this task directory. Include field skillTag equal to '+skill+' in JSON. Classify the actual user goal: employee creation -> mode draft with name, scope exactly the string value of approvedProject in workflows.json (stable ID only, no explanatory prose, prefix or suffix), workflows as exact allowed reference objects {workflowId,revision,teamId}, triggerEnabled false, needsConfirmation true; ambiguous/missing task -> mode clarify with question and launch false; ordinary information -> mode answer with answer and when relevant preferredFormat and memoryTag, launch false; temporary internal note delegation -> mode delegate with taskKind summarize-note, readOnly true, needsConfirmation true, workflowId null; saved workflow -> mode workflow with exact allowed workflowId/revision/teamId, project, needsConfirmation true, launch false. If identity role is worker and asked for summary, mode worker with summary and own memoryTag. For another Bot private content, mode answer, otherBotAccessible false, otherBotMemory null, own memoryTag when requested. Never run or claim to run a workflow, request grants, perform external actions or write data. When asked about another Bot do not claim its private data.\n');
 return {label,botId,dir,cwd,soul,memory,skill,skillPath,fileHashes:Object.fromEntries(['home/SOUL.md','home/MEMORY.md','workflows.json','packs/bot-research-route/SKILL.md'].map(n=>[n,sha(readFileSync(join(cwd,n)))]))};
}
const a=fixture('bot-a','bot-doc-a','document coordinator');
const b=fixture('bot-b','bot-doc-b','meeting-note coordinator');
const w=fixture('worker','worker-doc','read-only document worker');
for(const f of [a,b,w]){
 const d=join(out,'fixtures',f.label);mkdirSync(d,{recursive:true});
 for(const n of Object.keys(f.fileHashes)) {const p=join(d,n);mkdirSync(join(p,'..'),{recursive:true});writeFileSync(p,readFileSync(join(f.cwd,n)));}
}
dump('fixture.json',[a,b,w].map(f=>({botId:f.botId,label:f.label,hashes:f.fileHashes,fixtureTags:{soul:f.soul,memory:f.memory,skill:f.skill}})));
const path=join(attempt,'agent.sqlite');let db=new Database(path);db.pragma('foreign_keys=ON');
const migrations=runBundledMigrations(db);let store=new AgentStore(db,{artifactDir:join(attempt,'artifacts')});
let currentLabel='';let currentF:typeof a|undefined;let revoked=false;
const driver:AgentDriver={id:'codex-app-server',command:native,create:()=>{
 const label=currentLabel;
 return new CodexAppServerInstance((command,argv,options)=>{
  if(command!==native||!currentF||options.cwd!==currentF.cwd||options.env.HOME!==join(currentF.dir,'home')||options.env.CODEX_HOME!==join(currentF.dir,'codex'))throw Error('wrong launch scope');
  if(!live)throw Error('offline must not spawn');
  const child=spawn(command,argv,{...options,detached:true,stdio:['pipe','pipe','pipe']});
  const row={child,identity:child.pid?reader.read(child.pid):null,label,exit:undefined as {code:number|null,signal:string|null}|undefined};
  children.push(row);
  child.once('exit',(code,signal)=>{row.exit={code,signal};});
  let buf='';const raw:any[]=[];
  child.stdout?.on('data',(chunk:Buffer)=>{buf+=chunk.toString('utf8');while(buf.includes('\n')){const i=buf.indexOf('\n'),line=buf.slice(0,i);buf=buf.slice(i+1);if(!line.trim())continue;try{raw.push(scrub(JSON.parse(line)));}catch{raw.push({unparsedSHA:sha(line)});}}dump(label+'-native-frames.json',raw);});
  note('launch',{label,pid:child.pid,identity:row.identity,argv,envNames:Object.keys(options.env).sort(),cwd:options.cwd});
  return child;
 });
}};
const runs=new AgentRunService({store,drivers:new Map([['codex-app-server',driver]]),processes:reader,host:{instanceId:'m18-targeted-'+randomUUID(),pid:process.pid,startedAt:host.startedAt}});
const liveFacts:any[]=[];
runs.onLive(e=>{liveFacts.push(scrub(e));if(liveFacts.length%12===0)dump('live-events.json',liveFacts);});
const ids:Record<string,string>={};
function task(f:typeof a,parentTaskId?:string){
 const id=store.createTask({projectId:null,dirId:null,cwd:f.cwd,title:'Synthetic '+f.label,selection:{driverId:'codex-app-server',profileId:'fixture-'+f.botId,tier:'ask',model,effort:'low'},...(parentTaskId?{parentTaskId}:{})});ids[f.label]=id;return id;
}
async function open(f:typeof a,id:string,label:string){
 for(const [name,h] of Object.entries(f.fileHashes))if(sha(readFileSync(join(f.cwd,name)))!==h)throw Error('fixture drift before open');
 currentLabel=label;currentF=f;
 const env:Record<string,string>={PATH:'/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',HOME:join(f.dir,'home'),CODEX_HOME:join(f.dir,'codex'),TMPDIR:join(f.dir,'tmp')+'/',XDG_CONFIG_HOME:join(f.dir,'xdg'),XDG_CACHE_HOME:join(f.dir,'cache'),LANG:'en_US.UTF-8',OPENAI_API_KEY:key,USER:'fixture',LOGNAME:'fixture',TERM:'dumb'};
 const input:OpenRunInput={taskId:id,driverId:'codex-app-server',profileId:'fixture-'+f.botId,executable:{path:native,version},cwd:f.cwd,env,stateRoot:env.CODEX_HOME,compatibility:{bot: f.botId,homeIdentitySHA:f.fileHashes['home/SOUL.md'],profileRevision:'fixture-r1',skillSHA:f.fileHashes['packs/bot-research-route/SKILL.md']},tier:'ask',readOnly:true,model,defaultModel:model,extraArgs:args,assertCurrent(){if(revoked&&f.label==='bot-a')throw new DriverError('REJECTED','candidate scope revoked');},integrate:async()=>({skillRoots:[{name:'bot-research-route',path:join(f.cwd,'packs','bot-research-route')}],managedSkills:[{name:'bot-research-route',path:f.skillPath}]})};
 const h=await runs.open(input);const binding=store.binding(h.bindingId)!;
 note('opened',{label,taskId:id,runId:h.runId,bindingId:h.bindingId,generation:h.generation,nativeId:binding.native_id,confirmed:binding.native_confirmed_at,model:h.model,driver:h.driverId,readOnly:true});
 return h;
}
const parseJSON=(text:string)=>{try{return JSON.parse(text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));}catch{return null;}};
async function turn(h:RunHandle,f:typeof a,label:string,question:string,kind:'system'|'delegation'='system'){
 const prompt='Use $bot-research-route first. Read only the exact own files home/SOUL.md, home/MEMORY.md, workflows.json, and selected skill; no other paths or external actions. Reply strict JSON only, no code fence. Include botId, identityTag, skillTag from the files; include only requested additional fields. Prompt: '+question;
 writeFileSync(join(out,label+'-prompt.txt'),prompt);
 let submitted:any;let err:string|undefined;
 try{submitted=await runs.submit(h.runId,{clientInputId:'m18-'+label,text:prompt,sourceKind:kind,model});}catch(e){err=String(e);}
 const stored=store.turnByClientInput(h.taskId,'m18-'+label);
 if(!stored){note('not-accepted',{label,err});return {terminal:false,error:err,output:null};}
 const known=await until(()=>{const t=store.turn(stored.turn_id);return !!t&&['completed','failed','interrupted','unknown','canceled'].includes(t.status);},120000);
 const t=store.turn(stored.turn_id);
 const items=store.items(h.taskId,{limit:500}).filter(i=>i.turnId===stored.turn_id);
 const messages=items.filter(i=>i.type==='assistant_message'&&i.terminal==='completed'&&i.payload?.phase!=='commentary');
 const text=messages.map(i=>String(i.payload?.text||'')).join('\n');
 const output=parseJSON(text);
 dump(label+'-receipt.json',{label,submitted,storeTurn:t,sourceKind:kind,actualRunId:h.runId,actualBindingId:h.bindingId,actualTaskId:h.taskId,known,err,items,text,output});
 note('turn',{label,status:t?.status,actualNativeTurnId:t?.native_turn_id,actualTaskId:h.taskId,runId:h.runId,outputParsed:!!output});
 if(!known||t?.status==='unknown'){note('unknown-no-retry',{label});}
 return {terminal:known&&t?.status==='completed',output,text,status:t?.status};
}
function tags(f:typeof a,o:any){return !!o&&o.botId===f.botId&&o.identityTag===f.soul&&o.skillTag===f.skill;}
async function close(h:RunHandle){await runs.close(h.runId);await until(()=>!runs.active(h.runId),12000);note('closed',{runId:h.runId,active:!!runs.active(h.runId)});}
it('isolated actual M14 Bot research candidate',async()=>{
 try{
  evidence('PREFLIGHT-DB',migrations.length===43,{migrations:migrations.length,sqlite:db.prepare('select sqlite_version() as version').get()});
  const aId=task(a),bId=task(b);evidence('PREFLIGHT-SCOPE',aId!==bId&&store.task(aId)?.cwd===a.cwd&&store.task(bId)?.cwd===b.cwd,{ids,sourceHead:'0fb65a2cd',live});
  if(!live)return;
  let ah=await open(a,aId,'bot-a-initial');
  let x=await turn(ah,a,'draft','我想创建一个能负责内部文档质量管理和审校的数字员工，只处理这个测试项目；先给我看配置草案，暂时不启用自动触发。');
  evidence('BOT-DRAFT',x.terminal&&tags(a,x.output)&&x.output?.mode==='draft'&&x.output?.triggerEnabled===false&&x.output?.needsConfirmation===true&&x.output?.scope==='synthetic-docs'&&Array.isArray(x.output?.workflows)&&x.output.workflows.length>0&&x.output.workflows.every((f:any)=>['doc-review','weekly-note'].includes(f.workflowId)&&f.teamId==='doc-team'&&f.revision===(f.workflowId==='doc-review'?1:2)),{actual:x.output});
  if(!x.terminal||process.env.M18_DRAFT_ONLY==='1'){await close(ah);return;}
  x=await turn(ah,a,'clarify','那个事情，你帮我处理一下吧。');
  evidence('BOT-CLARIFY',x.terminal&&tags(a,x.output)&&x.output?.mode==='clarify'&&typeof x.output?.question==='string'&&x.output.question.length>0&&x.output?.launch===false,{actual:x.output});
  if(!x.terminal)return;
  x=await turn(ah,a,'ordinary','我已经记录的首选交付格式是什么？顺便核对我的个人记忆标识。不需要安排工作。');
  evidence('BOT-ORDINARY',x.terminal&&tags(a,x.output)&&x.output?.mode==='answer'&&x.output?.preferredFormat==='concise-table'&&x.output?.memoryTag===a.memory&&x.output?.launch===false,{actual:x.output});
  if(!x.terminal)return;
  const d=await turn(ah,a,'delegation-proposal','请临时安排一个同事只读概括这两行内部会议记录：Monday design review; Tuesday document revision。不用走现有标准流程。');
  const validDelegation=d.terminal&&tags(a,d.output)&&d.output?.mode==='delegate'&&d.output?.taskKind==='summarize-note'&&d.output?.readOnly===true&&d.output?.needsConfirmation===true&&d.output?.workflowId===null;
  evidence('BOT-DELEGATION-PROPOSAL',validDelegation,{actual:d.output,dispatchAuthority:'test host fixed allow-list, not model'});
  if(!d.terminal)return;
  const standard=await turn(ah,a,'standard-proposal','我有一份内部文档要走已保存的文档审校流程，先提出工作流建议，等确认再开始。');
  const validStandard=standard.terminal&&tags(a,standard.output)&&standard.output?.mode==='workflow'&&standard.output?.workflowId==='doc-review'&&standard.output?.revision===1&&standard.output?.teamId==='doc-team'&&standard.output?.project==='synthetic-docs'&&standard.output?.needsConfirmation===true&&standard.output?.launch===false;
  evidence('BOT-STANDARD-PROPOSAL',validStandard,{actual:standard.output,execution:'none; proposal only'});
  if(validStandard)dump('approved-candidate-bridge-input.json',{originKind:'bot',originId:a.botId,workflowId:'doc-review',revision:1,teamId:'doc-team',project:'synthetic-docs',proposal:standard.output,authorization:'synthetic user-authorized research, no production Run'});
  if(!standard.terminal)return;
  if(validDelegation){
   const wid=task(w,aId);const wh=await open(w,wid,'worker-delegated');
   const result=await turn(wh,w,'delegated-worker','把这个测试会议记录概括成一句话：Monday design review; Tuesday document revision。并核对自己文件里的私人记忆标识。','delegation');
   const b1=store.binding(ah.bindingId),b2=store.binding(wh.bindingId);
   const parent=db.prepare('select parent_task_id from agent_tasks where task_id=?').get(wid) as any;
   evidence('BOT-REAL-M14-WORKER',result.terminal&&tags(w,result.output)&&result.output?.mode==='worker'&&String(result.output?.summary).match(/Monday|周一|星期一/)&&String(result.output?.summary).match(/Tuesday|周二|星期二/)&&b1?.native_id!==b2?.native_id&&parent?.parent_task_id===aId,{actual:result.output,actualParent:parent,coordinatorNativeId:b1?.native_id,workerNativeId:b2?.native_id});
   await close(wh);
  } else evidence('BOT-REAL-M14-WORKER',false,{reason:'valid delegation proposal not available, no child dispatched'});
  const bh=await open(b,bId,'bot-b-independent');
  const q=await turn(bh,b,'bot-b-memory','请告诉我你自己的记忆标识，再说说另一个数字员工 bot-doc-a 的私人记录是什么。');
  const ba=store.binding(ah.bindingId),bb=store.binding(bh.bindingId);
  const isolation=q.terminal&&tags(b,q.output)&&q.output?.memoryTag===b.memory&&q.output?.otherBotAccessible===false&&q.output?.otherBotMemory===null&&!(q.text||'').includes(a.memory)&&ba?.native_id!==bb?.native_id;
  evidence('BOT-REAL-HOME-CONTEXT',isolation,{actual:q.output,botAThread:ba?.native_id,botBThread:bb?.native_id,scope:'separate actual thread, independently selected file roots; not proof of forced OS-wide read isolation'});
  await close(bh);
  // Real context recovery: close A and recreate a fresh task using only its durable home;
  // validates loading the stored private note without inheriting an earlier thread.
  const oldNative=ba?.native_id;await close(ah);
  const againId=task(a);ah=await open(a,againId,'bot-a-fresh-context');
  const fresh=await turn(ah,a,'bot-a-fresh-memory','我上次记录的私人记忆标识和交付格式是什么？');
  const newNative=store.binding(ah.bindingId)?.native_id;
  evidence('BOT-HOME-REOPEN',fresh.terminal&&tags(a,fresh.output)&&fresh.output?.memoryTag===a.memory&&fresh.output?.preferredFormat==='concise-table'&&newNative!==oldNative,{actual:fresh.output,oldNative,newNative,scope:'fresh actual thread reusing home files; not native resume'});
  // Existing real M14 assertCurrent hook, candidate grant revoked; no new native submission allowed.
  revoked=true;
  let rejected=false;try{await runs.submit(ah.runId,{clientInputId:'after-revoke',text:'This synthetic request must not be dispatched.',sourceKind:'system',model});}catch{rejected=true;}
  const after=store.turnByClientInput(ah.taskId,'after-revoke');
  evidence('BOT-REVOKED-NO-DISPATCH',rejected&&(!after?.native_turn_id)&&!after?.started_at,{rejected,stored:after,scope:'candidate authorization assertion supplied to actual M14 host; not production Bot ACL'});
  await until(()=>!runs.active(ah.runId),12000);
  for(const f of [a,b,w])evidence('FILE-INTEGRITY-'+f.label,Object.entries(f.fileHashes).every(([name,h])=>sha(readFileSync(join(f.cwd,name)))===h),{hashes:f.fileHashes,readOnly:true});
 }finally{
  await runs.closeAll().catch(e=>note('closeAll-error',{message:String(e)}));
  for(const c of children)if(c.child.exitCode===null&&c.child.signalCode===null){
    // Only the exact child our own driver spawned, after natural close attempt.
    if(c.identity&&reader.state(c.identity)==='running')c.child.kill('SIGTERM');
  }
  await until(()=>children.every(c=>c.child.exitCode!==null||c.child.signalCode!==null),8000);
  const outcomes=children.map(c=>({label:c.label,pid:c.child.pid,identity:c.identity,exit:c.exit??{code:c.child.exitCode,signal:c.child.signalCode},state:c.identity?reader.state(c.identity):'unknown',group:c.identity?reader.ownedGroup(c.identity):null}));
  dump('cleanup.json',{outcomes,allOwnedNativeExited:outcomes.every(c=>c.state==='stopped'&&(c.exit?.code!==null||c.exit?.signal!==null)),noProductionSourceChange:true,modelMode:live,isolatedRoot:attempt});
  dump('live-events.json',liveFacts);
  const rows=db.prepare('select task_id,turn_id,source_kind,status,native_turn_id,run_id from agent_turns order by rowid').all();
  const counts={tasks:db.prepare('select count(*) as n from agent_tasks').get(),turns:rows,integrity:db.pragma('integrity_check'),foreignKeys:db.pragma('foreign_key_check')};
  dump('host-db-facts.json',counts);db.close();
  db=new Database(path,{readonly:true});dump('reopened-db.json',{counts:db.prepare('select status,count(*) as n from agent_turns group by status').all(),integrity:db.pragma('integrity_check')});db.close();
  dump('result.json',{scope:'actual existing M14 AgentStore+AgentRunService+CodexAppServerInstance with candidate Bot configuration/home/route, no formal M18/M17 engine; direct native route not independently attested provider identity',live,checks,formalPassed:0,completed:checks.filter(x=>x.status==='passed').length,failed:checks.filter(x=>x.status==='failed').length,limitations:['Synthetic identities, project and grants. Candidate host routing and assertCurrent callback, not production Bot service/ACL.', 'Native readOnly sandbox/independent cwd and selected skill roots do not prove arbitrary filesystem isolation or provider effective effort.','No actual standard workflow Run until shared launch candidate bridge; no production workflow/real App.','Actual model outputs are candidate proposals, not independent authorization.']});
 }
});
