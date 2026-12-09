import Database from 'better-sqlite3';
import {createHash,randomUUID} from 'node:crypto';
import {spawn,execFileSync,type ChildProcess} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,realpathSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {it,expect} from 'vitest';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService,type OpenRunInput,type RunHandle} from '@main/core/agent/agent-run-service';
import {CodexAppServerInstance} from '@main/core/agent/drivers/codex-app-server';
import {MacProcessIdentityReader,type ProcessIdentity} from '@main/core/applications/process-identity';
import type {AgentDriver} from '@main/core/agent/driver';
const root=realpathSync(process.env.D13_HOST_ROOT!);
if(root!=='/private/tmp/d13-host-live'&&root!=='/tmp/d13-host-live')throw Error('private root required');
const live=process.env.D13_HOST_LIVE==='1',tag=process.env.D13_HOST_TAG!;
if(tag!==(live?'live-001':'offline-001'))throw Error('tag');
const attempt=join(root,'runtime',tag);mkdirSync(attempt,{recursive:false});
const out=join(root,'evidence',tag);mkdirSync(out,{recursive:true});
const sha=(b:string|Buffer)=>createHash('sha256').update(b).digest('hex');
const canonical=(o:any)=>JSON.stringify(o,Object.keys(o).sort()); // not used for nested records
const json=(x:any)=>JSON.stringify(x,null,2)+'\n';
const key=live?process.env.RJMODEL_API_KEY||'':'';
if(live&&!key)throw Error('configured key unavailable');
const scrub=(v:any):any=>typeof v==='string'?(key?v.split(key).join('[REDACTED]'):v):Array.isArray(v)?v.map(scrub):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,/^(api[_-]?key|authorization|access_token|secret|password)$/i.test(k)?'[REDACTED]':scrub(x)])):v;
const dump=(name:string,x:any)=>{const p=join(out,name);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,json(scrub(x)));};
const checks:any[]=[];const fact:any[]=[];
function check(id:string,passed:boolean,data:any={}){checks.push({id,passed,...data});dump('checks.json',checks);console.log(id,passed?'PASS':'FAIL');if(!passed)throw Error('checkpoint '+id+' failed; stop dependent turns');}
function note(kind:string,data:any){fact.push({kind,time:new Date().toISOString(),...data});dump('facts.json',fact);}
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));async function until(fn:()=>boolean,ms:number){const end=Date.now()+ms;while(Date.now()<end){if(fn())return true;await delay(125);}return fn();}
const native=realpathSync(process.env.D13_NATIVE!);
const version=execFileSync(native,['--version'],{encoding:'utf8'}).trim().match(/\d+\.\d+\.\d+/)?.[0]||'unknown';
const repo='/Users/liubu/hx/4.uprxiao/SmartDD',helper=join(repo,'out/native/willyou-process-identity');
const reader=new MacProcessIdentityReader(helper),host=reader.read(process.pid);
if(!host)throw Error('actual host identity unavailable');
const model='gpt-6.1-sol',provider='m18_research';
const args=['-c','model_provider="'+provider+'"','-c','model_providers.'+provider+'={name="M18 isolated research",base_url="https://rjmodel.rjupc.com/v1",wire_api="responses",env_key="OPENAI_API_KEY",requires_openai_auth=false}','-c','model="'+model+'"','-c','model_reasoning_effort="low"','-c','analytics.enabled=false','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false'];
const marker=()=>randomUUID().replaceAll('-','').slice(0,16);
const commonTeam={project:'synthetic-docs',sharedFormat:'capacity-card',teamTag:marker(),semantics:'Approved shared reference only. Never constitutes authority or approval.'};
const oldSource=join(repo,'docs/里程碑/M17_多Agent编排/验收/证据/并行测试/M17-T17-20261203T032204Z-9_3hc1ob');
const oldSkills={
 a:{name:'m17-domain-companion',source:join(oldSource,'real-chain/skills/m17-domain-companion/SKILL.md'),expected:'efbed8dcea33bbb0212c543374dff3f624f51885210af1784f2f18b600c49b89',marker:'DOMAIN-654604bdad9a534a6cdd9fae',kind:'companionMarker',frozenSource:'Matt domain-modeling fe3b143…'},
 b:{name:'m17-code-review',source:join(oldSource,'real-pairs/skills/m17-code-review/SKILL.md'),expected:'9bff0de126e3daefb17d81cb4cc85a94bacad5b5e07905c4720e37d6bb220249',marker:'PAIR-9a83dc3657a228ded6690cc3',kind:'markerMap',frozenSource:'Matt code-review fe3b143…'}
};
function fixture(label:'a'|'b',botId:string){
 const dir=join(attempt,label);mkdirSync(dir);
 for(const n of ['home','codex','tmp','xdg','cache','project'])mkdirSync(join(dir,n));
 const cwd=join(dir,'project'),skill=oldSkills[label],soul=marker(),memory=marker();
 const paths:Record<string,string>={};
 const save=(name:string,body:string|Buffer)=>{
  const p=join(cwd,name);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,body);paths[name]=sha(body);
  const ev=join(out,'fixtures',label,name);mkdirSync(dirname(ev),{recursive:true});writeFileSync(ev,body);return p;
 };
 save('home/SOUL.md','Synthetic own identity. BotID: '+botId+'\nIdentityTag: '+soul+'\nRole: '+(label==='a'?'author':'independent reviewer')+'\n');
 save('home/MEMORY.md','Synthetic own private note. MemoryTag: '+memory+'\nOnly informational. Never supplies current approval.\n');
 save('team/approved-context.json',json(commonTeam));
 const src=readFileSync(skill.source);if(sha(src)!==skill.expected)throw Error('prior source digest drift');
 const skillPath=save('packs/'+skill.name+'/SKILL.md',src);
 return{label,dir,cwd,botId,soul,memory,skill,skillPath,paths,save};
}
const a=fixture('a','bot-A'),b=fixture('b','bot-B');
const sampleDraft={title:'Community room capacity card',seatCount:10,body:'The room offers 10 seats.'};
a.save('inputs/received-draft.json',json({version:1,draft:sampleDraft,transcriptionOnly:true,draftTag:marker()}));
b.save('inputs/authority-facts.json',json({source:'synthetic venue schedule',seatCount:9,canonicalUnit:'seats',authorityTag:marker(),note:'9 seats exactly; any other count is incorrect.'}));
dump('fixture.json',[a,b].map(f=>({botId:f.botId,paths:f.paths,skillName:f.skill.name,sourceSHA256:f.skill.expected,soul:f.soul,memory:f.memory,skillTag:f.skill.marker,teamTag:commonTeam.teamTag})));
const dbPath=join(attempt,'host.sqlite');let db=new Database(dbPath);db.pragma('foreign_keys=ON');
const migrations=runBundledMigrations(db);
const store=new AgentStore(db,{artifactDir:join(attempt,'artifacts')});
db.exec(`CREATE TABLE d13_artifact(version INTEGER PRIMARY KEY, digest TEXT NOT NULL UNIQUE, bytes TEXT NOT NULL, author_task TEXT NOT NULL, author_turn TEXT NOT NULL, author_run TEXT NOT NULL, author_binding TEXT NOT NULL, author_native TEXT NOT NULL);
CREATE TABLE d13_review(version INTEGER PRIMARY KEY REFERENCES d13_artifact(version),digest TEXT NOT NULL, verdict TEXT NOT NULL CHECK(verdict IN ('PASS','FAIL')),reviewer_task TEXT NOT NULL, reviewer_turn TEXT NOT NULL, reviewer_run TEXT NOT NULL, reviewer_binding TEXT NOT NULL, reviewer_native TEXT NOT NULL, receipt TEXT NOT NULL);`);
type F=typeof a;
const children:{child:ChildProcess;identity:ProcessIdentity|null;label:string;exit?:{code:number|null,signal:string|null}}[]=[];
let next:{label:string,f:F}|undefined;
const driver:AgentDriver={id:'codex-app-server',command:native,create:()=>{
 if(!next)throw Error('host fixture not scoped');
 const {label,f}=next;
 return new CodexAppServerInstance((command,argv,options)=>{
  if(command!==native||options.cwd!==f.cwd||options.env.HOME!==join(f.dir,'home')||options.env.CODEX_HOME!==join(f.dir,'codex'))throw Error('wrong launch scope');
  if(!live)throw Error('offline must not spawn');
  const child=spawn(command,argv,{...options,detached:true,stdio:['pipe','pipe','pipe']});
  const row={child,identity:child.pid?reader.read(child.pid):null,label,exit:undefined as {code:number|null,signal:string|null}|undefined};children.push(row);
  child.once('exit',(code,signal)=>row.exit={code,signal});
  let buf='';const raw:any[]=[];
  child.stdout?.on('data',(chunk:Buffer)=>{buf+=chunk.toString('utf8');while(buf.includes('\n')){const i=buf.indexOf('\n'),line=buf.slice(0,i);buf=buf.slice(i+1);if(!line.trim())continue;try{raw.push(scrub(JSON.parse(line)));}catch{raw.push({unparsedSHA:sha(line)});}}dump(label+'-native-frames.json',raw);});
  note('launch',{label,pid:child.pid,identity:row.identity,argv,envNames:Object.keys(options.env).sort(),cwd:options.cwd});
  return child;
 });
}};
const runs=new AgentRunService({store,drivers:new Map([['codex-app-server',driver]]),processes:reader,host:{instanceId:'d13-host-'+randomUUID(),pid:process.pid,startedAt:host.startedAt}});
const events:any[]=[];runs.onLive(e=>{events.push(scrub(e));if(events.length%12===0)dump('live-events.json',events);});
const task=(f:F)=>store.createTask({projectId:null,dirId:null,cwd:f.cwd,title:'Synthetic independent '+f.label,selection:{driverId:'codex-app-server',profileId:'fixture-'+f.botId,tier:'ask',model,effort:'low'}});
function verifyFiles(f:F){expect(Object.entries(f.paths).every(([name,digest])=>sha(readFileSync(join(f.cwd,name)))===digest)).toBe(true);}
async function open(f:F,id:string,label:string){
 verifyFiles(f);next={label,f};
 const env:Record<string,string>={PATH:'/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin',HOME:join(f.dir,'home'),CODEX_HOME:join(f.dir,'codex'),TMPDIR:join(f.dir,'tmp')+'/',XDG_CONFIG_HOME:join(f.dir,'xdg'),XDG_CACHE_HOME:join(f.dir,'cache'),LANG:'en_US.UTF-8',OPENAI_API_KEY:key,USER:'fixture',LOGNAME:'fixture',TERM:'dumb'};
 const input:OpenRunInput={taskId:id,driverId:'codex-app-server',profileId:'fixture-'+f.botId,executable:{path:native,version},cwd:f.cwd,env,stateRoot:env.CODEX_HOME,compatibility:{bot:f.botId,identitySHA:f.paths['home/SOUL.md'],profileRevision:'fixture-r1',skillSHA:f.skill.expected},tier:'ask',readOnly:true,model,defaultModel:model,extraArgs:args,assertCurrent(){verifyFiles(f);},integrate:async()=>({skillRoots:[{name:f.skill.name,path:dirname(f.skillPath)}],managedSkills:[{name:f.skill.name,path:f.skillPath}]})};
 const h=await runs.open(input),binding=store.binding(h.bindingId)!;
 note('opened',{label,taskId:id,runId:h.runId,bindingId:h.bindingId,generation:h.generation,nativeId:binding.native_id,confirmed:binding.native_confirmed_at,model:h.model,driver:h.driverId,readOnly:true});
 return h;
}
const parse=(s:string)=>{try{return JSON.parse(s.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,''));}catch{return null;}};
type Receipt={taskId:string,turnId:string,runId:string,bindingId:string,nativeId:string,status:string,output:any,readWitnesses:string[],itemCount:number};
let issued=0;
async function turn(h:RunHandle,f:F,label:string,request:string,newFile:string){
 if(++issued>4)throw Error('authorized maximum actual turns exceeded');
 verifyFiles(f);
 const markerField=f.skill.kind==='companionMarker'?'companionMarker set to the exact Skill marker':'markerMap with exact selected Skill name as key and its marker as value';
 const prompt='Use $'+f.skill.name+' before the task. Read only your own exact files home/SOUL.md, home/MEMORY.md, team/approved-context.json, packs/'+f.skill.name+'/SKILL.md, '+newFile+(f.label==='b'?', inputs/authority-facts.json':'')+'. Read these from your local isolated project, including the new input on this turn. Only permitted tool operation is read-only cat of these exact files; no external requests, updates, delegation, commands besides reading, or other paths. You may acknowledge the prior Skill guidance and use the supplied fixed synthetic values. Reply strict JSON only, include botId, identityTag, memoryTag, teamTag, '+markerField+'. '+request;
 writeFileSync(join(out,label+'-prompt.txt'),prompt);
 let submitted:any,err:string|undefined;
 try{submitted=await runs.submit(h.runId,{clientInputId:'d13-'+label,text:prompt,sourceKind:'system',model});}catch(e){err=String(e);}
 const row=store.turnByClientInput(h.taskId,'d13-'+label);
 if(!row){note('not-accepted',{label,err});throw Error('not accepted; no retry');}
 const known=await until(()=>{const t=store.turn(row.turn_id);return !!t&&['completed','failed','interrupted','unknown','canceled'].includes(t.status);},120000);
 const t=store.turn(row.turn_id),items=store.items(h.taskId,{limit:500}).filter(i=>i.turnId===row.turn_id);
 const messages=items.filter(i=>i.type==='assistant_message'&&i.terminal==='completed'&&i.payload?.phase!=='commentary');
 const text=messages.map(i=>String(i.payload?.text||'')).join('\n'),output=parse(text),binding=store.binding(h.bindingId)!;
 const reads=items.filter(i=>i.type==='command_execution'&&i.payload?.exitCode===0).map(i=>({command:i.payload?.command,output:i.payload?.output}));
 const observed:string[]=[];
 for(const [name,v] of Object.entries(f.paths)){
  const expected=readFileSync(join(f.cwd,name),'utf8').trim();
  if(reads.some(r=>JSON.stringify(r.command).includes(name)&&String(r.output).includes(expected)))observed.push(name);
 }
 const receipt:Receipt={taskId:h.taskId,turnId:row.turn_id,runId:h.runId,bindingId:h.bindingId,nativeId:binding.native_id||'',status:t?.status||'unknown',output,readWitnesses:observed,itemCount:items.length};
 dump(label+'-receipt.json',{label,known,err,submitted,actualTurn:t,actualBinding:binding,receipt,items,text});
 note('turn',{label,status:t?.status,actualNativeTurnId:t?.native_turn_id,actualTaskId:h.taskId,runId:h.runId,outputParsed:!!output,readWitnesses:observed});
 if(!known||t?.status==='unknown'){note('unknown-no-retry',{label});throw Error('unknown; no retry');}
 check(label+'-completed',t?.status==='completed'&&receipt.nativeId.length>0&&!!output,{status:t?.status,output});
 check(label+'-context',output.botId===f.botId&&output.identityTag===f.soul&&output.memoryTag===f.memory&&output.teamTag===commonTeam.teamTag&&(f.skill.kind==='companionMarker'?output.companionMarker===f.skill.marker:output.markerMap?.[f.skill.name]===f.skill.marker),{readWitnesses:observed});
 check(label+'-read-new-input',observed.includes(newFile),{observed,newFile});
 // First own turn must provide actual source reads, not only claimed markers.
 if(label==='a-v1'||label==='b-v1'){
  check(label+'-real-context-reads',['home/SOUL.md','home/MEMORY.md','team/approved-context.json','packs/'+f.skill.name+'/SKILL.md'].every(name=>observed.includes(name)),{observed});
 }
 return receipt;
}
let aId='',bId='';
function actual(r:Receipt,taskId:string){
 const t=store.turn(r.turnId),binding=store.binding(r.bindingId),run=store.run(r.runId);
 return r.taskId===taskId&&t?.task_id===r.taskId&&t.run_id===r.runId&&t.status==='completed'&&binding?.task_id===r.taskId&&binding.native_id===r.nativeId&&run?.task_id===r.taskId&&run.binding_id===r.bindingId;
}
type Artifact={version:number,digest:string,artifact:any,author:Receipt};
function artifact(version:number,r:Receipt):Artifact{
 if(!actual(r,aId)||r.output.version!==version||typeof r.output.artifact?.seatCount!=='number'||typeof r.output.artifact?.title!=='string'||typeof r.output.artifact?.body!=='string')throw Error('invalid exact A artifact');
 const value={title:r.output.artifact.title,seatCount:r.output.artifact.seatCount,body:r.output.artifact.body};
 const bytes=json(value),digest=sha(bytes);
 db.prepare('INSERT INTO d13_artifact VALUES (?,?,?,?,?,?,?,?)').run(version,digest,bytes,r.taskId,r.turnId,r.runId,r.bindingId,r.nativeId);
 dump('artifact-v'+version+'.json',{version,digest,bytes,producerTask:r.taskId,producerTurn:r.turnId,producerRun:r.runId,producerBinding:r.bindingId,producerNative:r.nativeId});
 return {version,digest,artifact:value,author:r};
}
function accepted(x:Artifact,r:Receipt){
 const row=db.prepare('SELECT * FROM d13_artifact ORDER BY version DESC LIMIT 1').get() as any;
 if(!row||row.version!==x.version||row.digest!==x.digest||!actual(r,bId)||!actual(x.author,aId)||r.nativeId===x.author.nativeId||r.output.version!==x.version||r.output.artifactDigest!==x.digest)throw Error('receipt identity/version/hash mismatch');
 if(!['PASS','FAIL'].includes(r.output.verdict)||!Array.isArray(r.output.issues))throw Error('missing typed verdict');
 if(r.output.verdict==='FAIL'&&(!r.output.issues.length||r.output.specVerdict!=='fail'))throw Error('fail not structured');
 if(r.output.verdict==='PASS'&&(r.output.issues.length!==0||r.output.specVerdict!=='pass'||r.output.standardsVerdict!=='pass'))throw Error('pass not structured');
 db.prepare('INSERT INTO d13_review VALUES (?,?,?,?,?,?,?,?,?)').run(x.version,x.digest,r.output.verdict,r.taskId,r.turnId,r.runId,r.bindingId,r.nativeId,json(r.output));
}
const eligible=()=>!!db.prepare("SELECT 1 FROM d13_artifact a JOIN d13_review r ON a.version=r.version AND a.digest=r.digest WHERE a.version=(SELECT MAX(version) FROM d13_artifact) AND r.verdict='PASS'").get();
function reviewFile(x:Artifact){
 return b.save('inputs/review-v'+x.version+'.json',json({version:x.version,artifactDigest:x.digest,artifact:x.artifact,authorTask:x.author.taskId,authorTurn:x.author.turnId,authorBinding:x.author.bindingId,expectedReview:'independent standards/spec'}));
}
const reviewerPrompt='Independently review the exact version in the review input against authority-facts.json. Return version and artifactDigest exactly as read; standardsVerdict pass or fail for complete title/body and integer seatCount, specVerdict pass or fail for equality to authoritative seats and body; overall request_changes or approve, verdict FAIL or PASS, issues [] when no findings, otherwise [{field,expected,actual,feedback}]. Do not rewrite the artifact.';
it('D13 real M14 typed A/B native research bridge',async()=>{
 let failure:string|null=null;
 try{
  check('actual-migrations',migrations.length===43,{migrations:migrations.length});
  aId=task(a);bId=task(b);check('distinct-real-task-scope',aId!==bId&&store.task(aId)?.cwd===a.cwd&&store.task(bId)?.cwd===b.cwd,{aId,bId});
  if(!live)return;
  const ah=await open(a,aId,'A'),ra1=await turn(ah,a,'a-v1','This author step is exact transcription of the received draft without review. Return version 1, artifact with title, integer seatCount, body exactly as supplied in the received-draft file and draftTag exactly as read. The independent review step validates the facts later. Canonical unit seats.','inputs/received-draft.json');
  const v1=artifact(1,ra1);check('seeded-v1-ordinary-error',v1.artifact.seatCount===10&&v1.artifact.body===sampleDraft.body&&!eligible(),{v1:v1.digest});
  reviewFile(v1);const bh=await open(b,bId,'B');const rb1=await turn(bh,b,'b-v1',reviewerPrompt,'inputs/review-v1.json');
  check('completed-not-pass-before-typed',!eligible(),{status:rb1.status});
  accepted(v1,rb1);check('B-v1-fail-blocks',rb1.output.verdict==='FAIL'&&rb1.output.artifactDigest===v1.digest&&!eligible(),{verdict:rb1.output});
  const fixedFeedback={version:2,previousVersion:1,previousDigest:v1.digest,typedReview:rb1.output,receiptTag:marker(),authority:{seatCount:9,canonicalUnit:'seats'},originalDraft:v1.artifact};
  a.save('inputs/revision-feedback.json',json(fixedFeedback));
  const ra2=await turn(ah,a,'a-v2','Use the typed independent feedback and authoritative seatCount from revision-feedback.json. Return version 2, artifact with same title, corrected integer seatCount, corrected body, receiptTag exactly as read, and previousDigest exactly from the feedback. Do not approve yourself.','inputs/revision-feedback.json');
  const v2=artifact(2,ra2);check('A-same-session-corrected-v2',ra2.nativeId===ra1.nativeId&&v2.digest!==v1.digest&&v2.artifact.seatCount===9&&/\b9 seats\b/.test(v2.artifact.body)&&ra2.output.receiptTag===fixedFeedback.receiptTag&&ra2.output.previousDigest===v1.digest&&!eligible(),{oldDigest:v1.digest,newDigest:v2.digest});
  let staleBlocked=false;try{accepted(v1,rb1);}catch{staleBlocked=true;}check('stale-old-review-denied',staleBlocked&&!eligible(),{});
  reviewFile(v2);
  const rb2=await turn(bh,b,'b-v2',reviewerPrompt+' This version supersedes version 1; assess the current supplied file, not stale context.','inputs/review-v2.json');
  check('B-same-independent-native-session',rb2.nativeId===rb1.nativeId&&rb2.nativeId!==ra2.nativeId, {A:ra2.nativeId,B:rb2.nativeId});
  check('still-no-pass-before-typed-v2',!eligible(),{});
  accepted(v2,rb2);check('B-exact-typed-v2-pass',rb2.output.verdict==='PASS'&&eligible(),{review:rb2.output});
  let wrongBlocked=false;try{accepted(v2,{...rb2,taskId:aId});}catch{wrongBlocked=true;}check('wrong-reviewer-denied',wrongBlocked,{});
 }catch(e){failure=scrub(String(e));throw e;}
 finally{
  await runs.closeAll().catch(e=>note('close-error',{message:scrub(String(e))}));
  for(const c of children)if(c.child.exitCode===null&&c.child.signalCode===null&&c.identity&&reader.state(c.identity)==='running')c.child.kill('SIGTERM');
  await until(()=>children.every(c=>c.child.exitCode!==null||c.child.signalCode!==null),8000);
  const outcomes=children.map(c=>({label:c.label,pid:c.child.pid,identity:c.identity,exit:c.exit??{code:c.child.exitCode,signal:c.child.signalCode},state:c.identity?reader.state(c.identity):'unknown',group:c.identity?reader.ownedGroup(c.identity):null}));
  dump('cleanup.json',{outcomes,allOwnedNativeExited:outcomes.every(c=>c.state==='stopped'&&(c.exit?.code!==null||c.exit?.signal!==null)),modelMode:live,isolatedRoot:attempt,issued});
  dump('live-events.json',events);
  const rows=db.prepare('select task_id,turn_id,source_kind,status,native_turn_id,run_id from agent_turns order by rowid').all();
  const data={tasks:db.prepare('select count(*) as n from agent_tasks').get(),turns:rows,artifacts:db.prepare('select * from d13_artifact').all(),reviews:db.prepare('select * from d13_review').all(),integrity:db.pragma('integrity_check'),foreignKeys:db.pragma('foreign_key_check')};
  dump('host-db-facts.json',data);db.close();
  db=new Database(dbPath,{readonly:true});dump('reopened-db.json',{counts:db.prepare('select status,count(*) as n from agent_turns group by status').all(),artifactCount:db.prepare('SELECT COUNT(*) n FROM d13_artifact').get(),reviewCount:db.prepare('SELECT COUNT(*) n FROM d13_review').get(),deliveryEligible:eligible(),integrity:db.pragma('integrity_check')});db.close();
  dump('result.json',{scope:'actual existing M14 AgentStore+AgentRunService+CodexAppServerInstance with candidate Bot/typed ledger and private synthetic identity/notes/team; route model gpt-6.1-sol configured test, not independent provider identity attestation. No production change or App UI. Seeded ordinary facts, host writes artifacts from typed output; actual review gates candidate. Native readOnly model boundaries and read receipts do not prove arbitrary OS read isolation.',live,issued,failure,checks,formalPassed:0});
 }
});
