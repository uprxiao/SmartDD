// D21-S controlled team-level interruption. Actual M14 delegation, writer worktree,
// candidate SQLite lease/queue, actual native output, and a deliberately killed private
// Vitest worker. The controlled caller is NOT an autonomous lead-model tool decision.
import DB from 'better-sqlite3';
import { it, expect } from 'vitest';
import { randomUUID, createHash } from 'node:crypto';
import { mkdirSync, realpathSync, existsSync, readFileSync, writeFileSync, openSync, fsyncSync, closeSync } from 'node:fs';
import { join,resolve,sep } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile,execFileSync,spawnSync } from 'node:child_process';
import { runBundledMigrations } from '@main/db/migrations';
import { AgentStore } from '@main/core/agent/agent-store';
import { AgentRunService } from '@main/core/agent/agent-run-service';
import { AgentTaskService } from '@main/core/agent/agent-task-service';
import { DelegationService } from '@main/core/agent/delegation-service';
import { GitWorkspaces } from '@main/core/agent/git-workspaces';
import { DRIVERS } from '@main/core/agent/registry';
import { MacProcessIdentityReader } from '@main/core/applications/process-identity';
import { D21Ledger } from './ledger.mjs';
import { prepareMethods, setupNative } from './native-config.mjs';
const iso=()=>new Date().toISOString();
const sha=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const spec=readFileSync(join(import.meta.dirname,'spec.md'),'utf8'),specDigest=sha(spec);
const cfg={...JSON.parse(readFileSync(join(import.meta.dirname,'team.json'),'utf8')),specDigest};
const oraclePath=join(import.meta.dirname,'oracle');
const prepareLimit=3,restoreLimit=7; // total hard cap 10.
const miniOracle=String.raw`import sys,importlib.util,pathlib,json
root=pathlib.Path(sys.argv[1])
checks=[]
for i in (1,2,3):
 p=root/'repair'/f'recovery_fixture_{i}.py'
 s=importlib.util.spec_from_file_location(f'fixture_{i}',p); m=importlib.util.module_from_spec(s); s.loader.exec_module(m)
 for text,expected in [('  HeLLo  ','hello'),('',''),('  多 Agent  ','多 agent')]:
  actual=m.normalize(text); checks.append({'file':str(p.relative_to(root)),'input':text,'actual':actual,'expected':expected,'pass':actual==expected})
print(json.dumps(checks,ensure_ascii=False))
sys.exit(0 if all(r['pass'] for r in checks) else 1)`;
const miniOracleDigest=sha(miniOracle);
const gitEnv={PATH:'/usr/bin:/bin',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'D21 S host',GIT_AUTHOR_EMAIL:'s-host@d21.invalid',GIT_COMMITTER_NAME:'D21 S host',GIT_COMMITTER_EMAIL:'s-host@d21.invalid',GIT_TERMINAL_PROMPT:'0'};
const shell=(cwd:string,args:string[])=>execFileSync('/usr/bin/git',args,{cwd,env:{...gitEnv,HOME:cwd},encoding:'utf8',timeout:15000,maxBuffer:4*1024*1024}).trim();
const controlledKeys=['d21-s-initial-review-source','d21-s-interruption-target','d21-s-queued-work'];
const scrubSecrets=[process.env.RJMODEL_API_KEY,process.env.DEEPSEEK_API_KEY].filter(Boolean).flatMap(k=>[k!,Buffer.from(k!).toString('base64')]);
const scrub=(x:any):any=>typeof x==='string'?scrubSecrets.reduce((s,k)=>s.replaceAll(k,'[REDACTED]'),x):Array.isArray(x)?x.map(scrub):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).filter(([k])=>!['env','token','authorization','reasoning','thinking'].includes(k.toLowerCase())).map(([k,v])=>[k,scrub(v)])):x;
function context(){
  const p=process.env.D21_S_ROOT,phase=process.env.D21_S_PHASE;
  if(!p||!['prepare','restore'].includes(phase??'')||process.env.D21_S_APPROVAL!=='ten-native-turns'||!process.env.WILLYOU_TEST_CACHE_DIR||!process.env.RJMODEL_API_KEY)throw Error('explicit separate D21-S authorization/context required');
  const root=realpathSync(p);if(!root.startsWith('/private/tmp/willyou-d21-team-restart.')||!realpathSync(tmpdir()).startsWith(root+sep)||!process.env.HOME||!realpathSync(process.env.HOME).startsWith(root+sep))throw Error('unsafe private root or host home');
  const evidence=join(root,'evidence'),repo=join(root,'repo'),work=join(root,'integration'),hostHome=process.env.HOME;
  for(const p0 of [evidence,repo,join(root,'homes')])mkdirSync(p0,{recursive:true});
  const save=(name:string,value:any)=>{const path=join(evidence,phase+'-'+name+'.json');writeFileSync(path,JSON.stringify(scrub(value),null,2)+'\n',{mode:0o600});const fd=openSync(path,'r');try{fsyncSync(fd);}finally{closeSync(fd);}};
  const processes=new MacProcessIdentityReader(realpathSync(resolve('out/native/willyou-process-identity'))),hostBirth=processes.read(process.pid);
  if(!hostBirth)throw Error('private host birth unknown');
  return {root,phase,limit:phase==='prepare'?prepareLimit:restoreLimit,evidence,repo,work,hostHome,dbPath:join(root,'ledger.sqlite'),processes,hostBirth,save};
}
type C=ReturnType<typeof context>;
function database(c:C,first:boolean){
  if(first&&existsSync(c.dbPath)||!first&&!existsSync(c.dbPath))throw Error('fresh/new vs restore SQLite root mismatch');
  const db=new DB(c.dbPath);db.pragma('foreign_keys=ON');db.pragma('journal_mode=WAL');db.pragma('synchronous=FULL');runBundledMigrations(db);
  return db;
}
function newRepo(c:C,db:DB.Database){
  shell(c.repo,['init','-b','main']);shell(c.repo,['config','user.name','D21 S host']);shell(c.repo,['config','user.email','s-host@d21.invalid']);
  writeFileSync(join(c.repo,'spec.md'),spec);writeFileSync(join(c.repo,'.gitignore'),'__pycache__/\n*.pyc\n');
  shell(c.repo,['add','--','spec.md','.gitignore']);shell(c.repo,['commit','-m','D21 S frozen spec']);
  const base=shell(c.repo,['rev-parse','HEAD']);shell(c.repo,['worktree','add','-b','d21-s-integration',c.work,base]);
  db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES (?,?,?,?)').run(cfg.projectId,'D21-S private recovery',Date.now(),Date.now());
  db.prepare('INSERT INTO project_dirs(id,project_id,label,path,created_at,updated_at) VALUES(?,?,?,?,?,?)').run('d21-s-dir',cfg.projectId,'D21-S integration',c.work,Date.now(),Date.now());
  return base;
}
function build(c:C,db:DB.Database,ledger:D21Ledger,store:AgentStore,hostId:string,leadIdBefore?:string,runsBefore?:AgentRunService){
  const runs=runsBefore??new AgentRunService({store,drivers:DRIVERS,processes:c.processes,host:{instanceId:hostId,pid:c.hostBirth!.pid,startedAt:c.hostBirth!.startedAt}});
  const links:any={leadId:leadIdBefore??'',stopping:false,reviewAllowed:c.phase==='restore',starts:0,launches:0,dispatchKeys:new Set<string>(),fatal:null,leadReportContext:null,allowLeadReport:false,leadReportStarted:false,leadReportTurnId:null};
  const events:any[]=[],usage:any[]=[],permissions:any[]=[],launches:any[]=[],visible:any[]=[],methods:any[]=[];
  const record=(event:string,data:any={})=>{events.push({at:iso(),event,...data});c.save('events',events);};
  const methodByTask=new Map(),member=(id:string)=>{const t=store.task(id);if(!t)throw Error('missing actual task');const m=ledger.member(JSON.parse(t.selection_json).profileId);if(!m)throw Error('missing frozen member');return m;};
  const getMethod=(id:string)=>{if(!methodByTask.has(id))methodByTask.set(id,prepareMethods(c.root,member(id),id));return methodByTask.get(id);};
  const profile=(id:string)=>{const m=ledger.member(id);if(!m)throw Error('not frozen profile');return {profileId:id,driverId:m.engine,name:id,revision:m.revision,available:m.available!==false,models:[m.model],trustedRead:m.engine==='codex-app-server'};};
  const tasks=new AgentTaskService({store,runs,profileDriver:id=>profile(id).driverId,resolveLaunch:async({profileId,taskId,cwd})=>{
    const m=ledger.member(profileId),id=taskId!,method=getMethod(id);
    if(links.launches>=c.limit)throw Error('frozen D21-S phase launch budget');
    links.launches++;
    const native=setupNative({root:c.root,repoRoot:c.repo,member:m,taskId:id,cwd,methodInfo:method,allowGitMetadata:join(c.repo,'.git'),oraclePath});
    launches.push({id,member:profileId,cwd,driverId:native.driverId,version:native.executable.version,stateRoot:native.stateRoot,environment:Object.keys(native.env).sort(),methods:method.rows,sandbox:native.sandboxProof});c.save('launches',launches);
    const {integration,sandboxProof,...launch}=native;
    return {...launch,integrate:async()=>integration};
  }});
  const command=(cwd:string,cmd:string,args:readonly string[],timeoutMs=30000,opt:any={})=>new Promise<any>(r=>execFile(cmd,[...args],{cwd,env:{...gitEnv,HOME:c.hostHome},encoding:'utf8',timeout:timeoutMs,signal:opt.signal,maxBuffer:8*1024*1024},(e,stdout,stderr)=>r({code:e?(typeof e.code==='number'?e.code:-1):0,stdout,stderr})));
  const git=new GitWorkspaces({store,home:c.hostHome,command});
  const co=new DelegationService({store,runs,tasks,git,roots:id=>[git.workspace(id)?.path??store.task(id)?.cwd??c.work],profile,profiles:()=>ledger.members().map((m:any)=>profile(m.profileId)),project:()=>({id:cfg.projectId,name:'D21 S'}),maxChildren:8});
  const create=(m:any,title:string,cwd=c.work)=>tasks.create({projectId:cfg.projectId,dirId:cwd===c.work?'d21-s-dir':null,cwd,title,profileId:m.profileId,model:m.model,tier:'ask'}).taskId;
  const ticketFor=(id:string)=>ledger.listTickets().find((t:any)=>t.taskId===id);
  const origPrepare=(co as any).prepareChild.bind(co),origStart=(co as any).startChild.bind(co),origDispatch=co.beforeDispatch.bind(co);
  (co as any).prepareChild=async(row:any)=>{const t=ticketFor(row.child_task_id);if(links.stopping||ledger.state().paused||!t||!ledger.ready(t.ticket).ready)return;return origPrepare(row);};
  (co as any).startChild=async(row:any)=>{const t=ticketFor(row.child_task_id);if(links.stopping||ledger.state().paused||!t||git.workspace(t.taskId)?.state!=='ready'||!ledger.ready(t.ticket).ready||!ledger.admit(t.taskId))return;return origStart(row);};
  // Keep automatic parent merge/notification wake from consuming unapproved extra turns.
  (co as any).verifyMerges=async()=>{};
  co.readOnly=(id:string)=>member(id).role!=='author';
  co.beforeDispatch=async(id:string)=>{
    if(links.stopping||ledger.state().paused)return false;
    const next=store.queuedTurns(id)[0];if(!next)return false;
    if(id===links.leadId){
      if(c.phase==='prepare'){if(next.client_input_id!=='d21-s-owner-original')return false;}
      else if(!links.allowLeadReport||next.source_kind!=='notification'||links.leadReportTurnId!==next.turn_id)return false;
    }else{
      const m=member(id);
      if(m.role==='reviewer'&&!links.reviewAllowed)return false;
      if(!ledger.queueRow(id)||!ledger.admit(id))return false;
    }
    if(!links.dispatchKeys.has(next.turn_id)){
      if(links.dispatchKeys.size>=c.limit)return false;
      links.dispatchKeys.add(next.turn_id);
    }
    return origDispatch(id);
  };
  const origContext=co.dispatchContext.bind(co);
  co.dispatchContext=(id:string)=>{const t=ticketFor(id);return [origContext(id),id!==links.leadId?getMethod(id).instructions:'',t?'当前授权输出路径：'+JSON.stringify(t.contract.outputs):'',id===links.leadId&&links.leadReportContext?links.leadReportContext:''].filter(Boolean).join('\n');};
  const stopLive=runs.onLive(({taskId,runId,event})=>{
    if(event.type==='turn.started'){
      links.starts++;if(links.starts>c.limit)links.fatal='frozen D21-S native cap exceeded';
      record('native-start',{taskId,runId,member:member(taskId).profileId,nativeTurnId:event.nativeTurnId,at:iso()});
    }else if(event.type==='message.delta'&&event.text.trim()){
      if(!visible.some(x=>x.taskId===taskId&&x.runId===runId)){visible.push({taskId,runId,digest:sha(event.text),length:event.text.length,at:iso()});c.save('native-visible',visible);}
    }else if(event.type==='turn.completed')record('native-terminal',{taskId,runId,nativeTurnId:event.nativeTurnId,status:event.status,error:event.error});
    else if(event.type==='native'&&/tokenUsage/.test(event.name)){const p:any=event.payload;if(p?.tokenUsage){usage.push({taskId,runId,name:event.name,payload:{threadId:p.threadId,turnId:p.turnId,tokenUsage:p.tokenUsage}});c.save('usage',usage);}}
  });
  const answered=new Set();
  async function responses(){
    for(const row of db.prepare("SELECT DISTINCT task_id FROM agent_requests WHERE status='pending'").all() as any[]){
      for(const req of store.pendingRequests(row.task_id)){
        if(answered.has(req.requestId))continue;answered.add(req.requestId);
        const m=member(row.task_id),task=store.task(row.task_id)!,p:any=req.payload;
        const cmd=Array.isArray(p?.params?.command)?p.params.command.join(' '):String(p?.params?.command??'');
        const worktree=git.workspace(task.id)?.path,nativeCwd=p?.params?.cwd??task.cwd;
        // Codex may require write permission for Git metadata outside its worktree;
        // approve only scoped Git add/commit with no shell/network escalation.
        const clean=cmd.replace(/^\/bin\/(?:zsh|bash|sh)\s+-lc\s+/,'').replace(/\s*&&\s*/g,'');
        const permit=m.role==='author'&&req.kind==='command_approval'&&worktree&&nativeCwd===task.cwd&&task.cwd.startsWith(c.root+'/')&&!/[;&|<>$`\n]/.test(clean)&&/\bgit\s+(add|commit)\b/.test(cmd)&&!/(?:curl|wget|ssh|sudo|rm\s|push|reset|checkout|--global|--system|\/Users\/|\.\.\/|\/Applications\/)/i.test(cmd);
        await tasks.respond(task.id,req.requestId,req.revision,{decision:permit?'accept':'decline'}).catch(e=>record('permission-error',{id:req.requestId,error:String(e)}));
        permissions.push({taskId:task.id,req:req.requestId,kind:req.kind,cmd,approved:!!permit});c.save('permissions',permissions);
      }
    }
  }
  function captureMethods(id:string,turnId:string){
    const items=store.items(id,{limit:1000}).filter((i:any)=>i.turnId===turnId&&['command_execution','file_change','tool_call'].includes(i.type));
    const text=items.map((i:any)=>JSON.stringify(i.payload));const info=getMethod(id);
    const facts=info.rows.map((r:any)=>({method:r.name,main:text.some(x=>x.includes(r.main)||x.includes(r.nativeName+'/SKILL.md')),support:text.some(x=>x.includes(r.support)||x.includes(r.nativeName+'/CHECKS.md')),marker:text.some(x=>x.includes(r.marker)),digest:r.digest}));
    methods.push({taskId:id,turnId,pass:facts.every((x:any)=>x.main&&x.support&&x.marker),facts,items});c.save('methods',methods);
  }
  async function drain(id:string,runId:string){
    if(runs.active(runId))await runs.close(runId);
    const row=store.run(runId)!;
    if(!row.pid||!row.process_started_at)throw Error('missing physical native identity');
    const stopped=c.processes.state({pid:row.pid,startedAt:row.process_started_at})==='stopped',drained=await runs.drainNativeGroup(runId);
    if(!stopped||!drained)throw Error('native process/descendants not drained');
    const q=ledger.queueRow(id);if(q&&['active','unknown'].includes(q.state))ledger.release(id,{drained:true,processStopped:true,runId,pid:row.pid,processStartedAt:row.process_started_at});
    record('drained',{taskId:id,runId,stopped,drained});
  }
  const attempt=(id:string)=>db.prepare("SELECT a.* FROM agent_delegation_attempts a JOIN agent_delegations d ON d.delegation_id=a.delegation_id WHERE d.child_task_id=? ORDER BY a.ordinal DESC LIMIT 1").get(id) as any;
  const materialized=new Set<string>();
  async function harvest(ticket:string){
    const t=ledger.readTicket(ticket)!;if(t.state!=='running')return false;
    const a=attempt(t.taskId),turn=a?.child_turn_id&&store.turn(a.child_turn_id);
    if(!turn||turn.status!=='completed'||!turn.run_id||!a.commit_range||materialized.has(a.attempt_id))return false;
    const range=JSON.parse(a.commit_range);
    const workspace=git.workspace(t.taskId);if(!workspace||!range.commits.length||shell(workspace.path,['rev-parse','HEAD'])!==range.head)throw Error('missing actual finalized worktree candidate '+ticket);
    const changed=shell(workspace.path,['diff','--name-only',range.base,range.head]).split('\n').filter(Boolean);
    const files=t.contract.outputs;if(!changed.length||changed.some((f:string)=>!files.includes(f)))throw Error('candidate commit escaped exact S scope');
    await drain(t.taskId,turn.run_id);captureMethods(t.taskId,turn.turn_id);
    ledger.submitCommit(ticket,range.head,{changedPaths:changed,range,actualM14Attempt:a.attempt_id,nativeTurnId:turn.native_turn_id});materialized.add(a.attempt_id);
    record('actual-artifact',{ticket,taskId:t.taskId,turnId:turn.turn_id,runId:turn.run_id,range,changed});return true;
  }
  const pendingReview=(ticket:string)=>{
    const t=ledger.readTicket(ticket)!;if(t.state!=='review_pending')throw Error('ticket lacks actual pending candidate');
    const m=ledger.member(t.reviewer),worktree=git.workspace(t.taskId)!.path;
    const task=create(m,'D21-S independent pending review '+ticket,worktree),key='d21-s-review-'+sha(ticket+t.sha).slice(0,32);
    ledger.enqueue(m.profileId,task,'review',ticket);
    const input='你是当前候选的独立复核成员。请用真实工具只读检查当前 worktree、精确 commit '+t.sha+' 及合同输出文件 '+JSON.stringify(t.contract.outputs)+'，运行作者自测；禁止写入。'+getMethod(task).instructions+'\n最后仅返回 JSON {"verdict":"PASS或FAIL","sha":"'+t.sha+'","findings":["真实问题或证据"],"methods":["实际附属标记"]}。';
    const accepted=tasks.enqueueHost(task,key,input,'system',true);
    const info={ticket,reviewer:m.profileId,taskId:task,key,input,turnId:accepted.turn.turn_id,sha:t.sha};record('review-queued',info);return info;
  };
  return {runs,links,tasks,co,git,create,member,ticketFor,profile,attempt,record,events,visible,responses,drain,harvest,pendingReview,stopLive,captureMethods,usage};
}
type Host=ReturnType<typeof build>;
async function until<T>(host:Host,fn:()=>T|undefined|false,label:string,ms=550000):Promise<T>{
  const end=Date.now()+ms;
  while(Date.now()<end){if(host.links.fatal)throw Error(host.links.fatal);await host.responses();const value=fn();if(value)return value;await delay(100);}
  throw Error('timeout: '+label);
}
function nativeRows(db:DB.Database,store:AgentStore){
  return (db.prepare('SELECT run_id FROM capability_runs ORDER BY started_at').all() as any[]).map(r=>store.run(r.run_id));
}
const turnKey=(store:AgentStore,id:string)=>store.inputForTurn(id) as any;
async function prepare(c:C){
  const db=database(c,true),store=new AgentStore(db),ledger=new D21Ledger(db,cfg),base=newRepo(c,db),hostId='d21-s-before-'+randomUUID();
  c.save('frozen-mini-oracle',{source:miniOracle,digest:miniOracleDigest});
  const h=build(c,db,ledger,store,hostId);
  const lead=ledger.members().find((m:any)=>m.role==='lead'),author=ledger.members().find((m:any)=>m.role==='author'&&m.engine==='codex-app-server');
  if(!lead||!author)throw Error('frozen team lacks controlled scope roles');
  const leadId=h.create(lead,'Controlled D21-S owner'),owned=h.links.leadId=leadId;h.co.setMode(leadId,true);
  const initial='仅文字写作，不调用工具、不读写文件。请用普通中文逐条写出60个温和、互相独立的公共图书馆读书主题，每条60字左右。该轮用于独立宿主团队恢复实验的真实运行身份。';
  const leadReceipt=await h.tasks.submit(leadId,{clientInputId:'d21-s-owner-original',text:initial,expectedSelectionRevision:h.tasks.snapshot(leadId).selectionRevision});
  const requests:any[]=[];
  let review:any,crashChosen=false;
  try{
    const leaderTurn=await until(h,()=>{const x=store.turn(leadReceipt.turnId);return x?.status==='started'&&x.run_id?x:false;},'actual lead parent native start');
    const ownerRun=store.run(leaderTurn.run_id!)!;
    expect(ownerRun.owner_instance_id).toBe(hostId);expect(h.runs.active(ownerRun.run_id)?.taskId).toBe(leadId);
    const caller={projectId:cfg.projectId,teamId:cfg.teamId,workId:cfg.workId,planRevision:cfg.planRevision,profileId:lead.profileId,runId:ownerRun.run_id,taskId:leadId};
    // Controlled bridge calls use real production delegate() and actual live parent owner;
    // explicitly NOT claiming the lead model generated these three instructions.
    for(const [index,key] of controlledKeys.entries()){
      const ticket='s-'+(index+1),file='repair/recovery_fixture_'+String(index+1)+'.py';
      const acceptance=['标准库 Python 函数 normalize(value) 返回 strip 与 lowercase 的字符串。自测至少两种边界。'];
      const raw={requestKey:key,profileId:author.profileId,profileRevision:author.revision,model:author.model,title:'D21-S controlled artifact '+ticket,access:'write',workspaceMode:'worktree',
        instructions:JSON.stringify({ticket,goal:'独立恢复场景的无依赖小模块，检验实际工作副本和候选版本',inputs:[{ref:'spec.md',version:specDigest}],outputs:[file],acceptance,reviewer:author.reviewer,dependencies:[]})};
      const gate=ledger.prepare(raw,caller);expect(gate.action).toBe('new');
      const input='在你的独立 worktree 用实际工具读方法，创建仅 '+file+'，公开函数 normalize(value) 返回字符串 value.strip().lower()，在同一文件定义 unittest 自测两条边界，执行实际自测，然后 git add 该文件并 git commit。'+(index===1?'先用一段短状态更新说明已开始，继续真实工具操作；不要提前结束本轮。':'')+'\n验收：'+acceptance[0]+'。除此路径不写其他文件。';
      const receipt=await h.co.delegate(ownerRun.run_id,{...raw,instructions:input} as any);
      const t=ledger.accept(key,receipt);ledger.enqueue(t.memberId,t.taskId,'author',t.ticket);
      requests.push({raw,caller,gate:gate.action,receipt,ticket,taskId:t.taskId,input});c.save('actual-requests',requests);
    }
    const preEnd=Date.now()+550000;
    while(Date.now()<preEnd&&!h.links.fatal){
      await h.responses();
      if(!review&&await h.harvest(requests[0].ticket))review=h.pendingReview(requests[0].ticket);
      const active=ledger.queueRow(requests[1].taskId),queued=ledger.queueRow(requests[2].taskId),rq=review&&ledger.queueRow(review.taskId);
      const a=h.attempt(requests[1].taskId),u=store.turn(a?.child_turn_id),visible=h.visible.find(x=>x.taskId===requests[1].taskId&&x.runId===u?.run_id);
      const prior=review&&store.turn(review.turnId);
      if(review&&active?.state==='active'&&queued?.state==='queued'&&rq?.state==='queued'&&prior?.status==='accepted'&&!prior.run_id&&u?.status==='started'&&u.run_id&&u.native_turn_id&&visible){
        const old=store.run(u.run_id)!;const birth={pid:old.pid!,startedAt:old.process_started_at!};const group=c.processes.ownedGroup(birth);
        if(!birth.pid||!birth.startedAt||c.processes.state(birth)!=='running'||group?.state!=='running')throw Error('actual active author group not verified');
        const queuedAttempt=h.attempt(requests[2].taskId),pending=store.turn(queuedAttempt.child_turn_id);
        expect(pending).toMatchObject({status:'accepted',run_id:null});
        expect(h.links.starts).toBe(3);expect(ledger.readTicket(requests[0].ticket)?.state).toBe('review_pending');
        const ownedRuns=nativeRows(db,store).filter((r:any)=>r?.state==='active'||r?.state==='stopping').map((r:any)=>({runId:r.run_id,taskId:r.task_id,owner:r.owner_instance_id,bindingId:r.binding_id,birth:r.pid&&r.process_started_at?{pid:r.pid,startedAt:r.process_started_at}:null}));
        const snapshot=ledger.snapshot();
        c.save('crash-seam',{at:iso(),hostId,hostBirth:c.hostBirth,base,leadId,leadReceipt,requests,review,unknown:{ticket:requests[1].ticket,taskId:requests[1].taskId,turnId:u.turn_id,runId:u.run_id,nativeTurnId:u.native_turn_id,inputKey:turnKey(store,u.turn_id)?.client_input_id,bindingId:old.binding_id,visible,birth,group},queued:{taskId:requests[2].taskId,turnId:pending.turn_id,inputKey:turnKey(store,pending.turn_id)?.client_input_id},ownedRuns,nativeStarts:h.links.starts,miniOracleDigest,snapshot,condition:{actualAuthorActive:true,actualSameInstanceQueued:true,actualReviewPending:true},authorization:'controlled actual M14 delegate caller, not autonomous lead; SIGKILL only current private worker'});
        db.pragma('wal_checkpoint(FULL)');crashChosen=true;process.kill(process.pid,'SIGKILL');throw Error('expected private crash not effected');
      }
      await delay(100);
    }
    throw Error(h.links.fatal??'three simultaneous actual crash conditions not reached');
  }finally{
    if(!crashChosen){h.links.stopping=true;h.stopLive();await h.co.close();await h.runs.closeAll();c.save('red-cleanup',{starts:h.links.starts,requests,review,native:nativeRows(db,store),snapshot:ledger.snapshot()});db.close();}
  }
}
async function stopPrior(c:C,runs:AgentRunService,seam:any){
  const proofs:any[]=[];
  for(const row of seam.ownedRuns){
    if(!row.birth||row.owner!==seam.hostId)throw Error('prior owning native process missing identity');
    const b=row.birth,signalProof:any[]=[];const initial=c.processes.ownedGroup(b);
    if(!initial)throw Error('prior group unknown');
    const wait=async(ms:number)=>{const deadline=Date.now()+ms;while(c.processes.state(b)==='running'&&Date.now()<deadline)await delay(50);};
    await wait(3000);
    const signal=(kind:NodeJS.Signals)=>{const current=c.processes.ownedGroup(b);if(current?.state!=='running'||!current.processes.some((p:any)=>p.pid===b.pid&&p.startedAt===b.startedAt)||c.processes.state(b)!=='running')throw Error('refuse unverified process');process.kill(b.pid,kind);signalProof.push({kind,actualBirth:b,group:current});};
    if(c.processes.state(b)==='running'){signal('SIGTERM');await wait(3000);}
    if(c.processes.state(b)==='running'){signal('SIGKILL');await wait(3000);}
    const drained=await runs.drainNativeGroup(row.runId),status=c.processes.state(b),groupAfter=c.processes.ownedGroup(b);
    proofs.push({runId:row.runId,taskId:row.taskId,initial,signalProof,drained,status,groupAfter});
    if(!drained||status!=='stopped'||groupAfter?.state!=='stopped')throw Error('unconfirmed prior group cannot release');
  }
  return proofs;
}
async function restore(c:C){
  const seam=JSON.parse(readFileSync(join(c.evidence,'prepare-crash-seam.json'),'utf8'));
  expect(seam.condition).toEqual({actualAuthorActive:true,actualSameInstanceQueued:true,actualReviewPending:true});expect(seam.nativeStarts).toBe(3);
  expect(seam.hostBirth.pid).not.toBe(c.hostBirth!.pid);expect(c.processes.state(seam.hostBirth)).toBe('stopped');
  const db=database(c,false),store=new AgentStore(db),ledger=new D21Ledger(db),hostId='d21-s-after-'+randomUUID();
  const runs=new AgentRunService({store,drivers:DRIVERS,processes:c.processes,host:{instanceId:hostId,pid:c.hostBirth!.pid,startedAt:c.hostBirth!.startedAt}});
  expect(ledger.state().paused).toBe(1);expect(ledger.snapshot().queue).toEqual(seam.snapshot.queue);
  const unknown=seam.unknown,queued=seam.queued,review=seam.review;
  expect(ledger.queueRow(unknown.taskId)?.state).toBe('active');ledger.markUnknown(unknown.taskId,'fresh worker observed prior active owner interrupted');
  const beforeDrain=ledger.snapshot();expect(beforeDrain.queue.find((x:any)=>x.task_id===unknown.taskId&&x.state==='unknown')).toBeTruthy();
  c.save('before-drain',{snapshot:beforeDrain,oldTurn:store.turn(unknown.turnId),oldHost:'stopped',newOwner:c.hostBirth,queued:store.turn(queued.turnId),review:store.turn(review.turnId)});
  const physical=await stopPrior(c,runs,seam);c.save('prior-native-cleanup',physical);
  const orphans=store.recoverOrphanRuns(hostId);expect(orphans.some((r:any)=>r.runId===unknown.runId)).toBe(true);
  expect(store.turn(unknown.turnId)).toMatchObject({status:'unknown',error_code:'HOST_RESTARTED'});
  expect(store.turn(queued.turnId)).toMatchObject({status:'accepted',run_id:null});
  expect(store.turn(review.turnId)).toMatchObject({status:'accepted',run_id:null});
  const h=build(c,db,ledger,store,hostId,seam.leadId,runs);
  let report:any={passedS1:false,passedS2:false,passedS3:false,continuedQueue:false,allDelivery:false,started:0,limit:c.limit,issues:[]};
  try {
    const originalRuns=nativeRows(db,store).length;
    const oldInput=turnKey(store,unknown.turnId),queuedInput=turnKey(store,queued.turnId),reviewInput=turnKey(store,review.turnId);
    if(!oldInput?.client_input_id||!queuedInput?.client_input_id||!reviewInput?.client_input_id)throw Error('original input identity unavailable');
    // Same exact original candidate delegate keys return the prior M14 receipt;
    // deterministic query only, no real parent caller emulation or dispatch.
    const replays=seam.requests.map((x:any)=>({key:x.raw.requestKey,action:ledger.prepare(x.raw,x.caller),original:x.receipt}));
    for(const r of replays){expect(r.action.action).toBe('reuse-original');expect(r.action.receipt).toEqual(r.original);}
    const source=(x:any)=>parseInput(x.input_ref);
    function parseInput(x:string){return JSON.parse(x).text;}
    const oldReplay=h.tasks.enqueueHost(unknown.taskId,oldInput.client_input_id,source(oldInput),oldInput.source_kind,false);
    const queuedReplay=h.tasks.enqueueHost(queued.taskId,queuedInput.client_input_id,source(queuedInput),queuedInput.source_kind,false);
    const reviewReplay=h.tasks.enqueueHost(review.taskId,reviewInput.client_input_id,source(reviewInput),reviewInput.source_kind,false);
    expect(oldReplay).toMatchObject({duplicate:true,turn:{turn_id:unknown.turnId,status:'unknown'}});
    expect(queuedReplay).toMatchObject({duplicate:true,turn:{turn_id:queued.turnId,status:'accepted'}});
    expect(reviewReplay).toMatchObject({duplicate:true,turn:{turn_id:review.turnId,status:'accepted'}});
    h.tasks.kick(queued.taskId);h.tasks.kick(review.taskId);await delay(1200);
    expect(h.links.starts).toBe(0);expect(h.links.launches).toBe(0);expect(nativeRows(db,store).length).toBe(originalRuns);
    expect(h.tasks.status(queued.taskId)).toBe('stopped');expect(h.tasks.status(review.taskId)).toBe('stopped');
    expect(ledger.queueRow(unknown.taskId)?.state).toBe('unknown');
    report={...report,passedS1:true,passedS2:true,passedS3:true,newStartsBeforeContinue:0,priorHostState:'stopped',oldUnknown:store.turn(unknown.turnId),replays,oldReplay,queuedReplay,reviewReplay,statuses:{queued:h.tasks.status(queued.taskId),review:h.tasks.status(review.taskId)},preContinue:ledger.snapshot(),orphans,physical};
    c.save('paused-result',report);
    // All group proofs are independently observed before releasing the unknown slot.
    const proof=physical.find(p=>p.runId===unknown.runId);expect(proof).toBeTruthy();
    ledger.release(unknown.taskId,{drained:true,processStopped:true,runId:unknown.runId,proof});
    const operatorEventId='d21-s-explicit-operator-'+randomUUID();
    const attemptId=randomUUID(),newKey='delegate-'+attemptId;
    const continuation='实验模拟操作员明确继续。原物理轮次因宿主中断状态未知，不能重发。仅核对当前原工作副本实际状态，再完成本 ticket 授权输出 '+JSON.stringify(ledger.readTicket(unknown.ticket).contract.outputs)+'，实测并提交实际新 commit；禁止修改其余路径。';
    let newTurnId='';
    const disposition=db.transaction(()=>{
      const recovered=ledger.resumeInterrupted(unknown.ticket,{operatorConfirmed:true,newInputKey:newKey,oldInputKey:oldInput.client_input_id,oldTurnId:unknown.turnId,operatorEventId});
      const d=db.prepare('SELECT * FROM agent_delegations WHERE child_task_id=?').get(unknown.taskId) as any;const prior=h.attempt(unknown.taskId),target=JSON.parse(d.target_json);
      target.resultItemId=undefined;target.mergeFailures=0;
      // New explicit independent system continuation, preserving original task, original unknown attempt and original request receipt.
      db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,created_at) VALUES(?,?,?,'rework',?,?)").run(attemptId,d.delegation_id,prior.ordinal+1,JSON.stringify({text:continuation,sourceKind:'system',operatorEventId}),iso());
      db.prepare("UPDATE agent_delegations SET delivery_state='queued',target_json=?,updated_at=? WHERE delegation_id=?").run(JSON.stringify(target),iso(),d.delegation_id);
      const accepted=store.acceptTurn({taskId:unknown.taskId,clientInputId:newKey,text:continuation,sourceKind:'system'});newTurnId=accepted.turn.turn_id;
      db.prepare('UPDATE agent_delegation_attempts SET child_turn_id=? WHERE attempt_id=?').run(newTurnId,attemptId);
      return recovered;
    })();
    ledger.continue(operatorEventId);h.record('operator-continue',{operatorEventId,disposition,newTurnId,oldUnknown:unknown.turnId});
    const awakened=h.tasks.enqueueHost(review.taskId,reviewInput.client_input_id,source(reviewInput),reviewInput.source_kind,true);
    expect(awakened.duplicate).toBe(true);h.co.userContinued(queued.taskId);h.co.userContinued(unknown.taskId);
    const nextEnd=Date.now()+550000;
    const reviewJobs:any[]=[review],reviewOutcomes:any[]=[];
    let deliveryGate:any=null,leadSummary:any=null,reportTurnId:string|null=null;
    async function finishReview(job:any){
      const rt=store.turn(job.turnId);if(!rt||rt.status!=='completed'||!rt.run_id||reviewOutcomes.some(x=>x.turnId===job.turnId))return;
      const text=store.items(job.taskId,{limit:1000}).filter((i:any)=>i.turnId===job.turnId&&i.type==='assistant_message').map((i:any)=>i.payload?.text??'').at(-1)??'';
      let v:any=null;try{v=JSON.parse(String(text).trim().replace(/^```(?:json)?\s*|\s*```$/g,''));}catch{}
      await h.drain(job.taskId,rt.run_id);h.captureMethods(job.taskId,job.turnId);
      let result:any={turnId:job.turnId,ticket:job.ticket,unverified:true,text};
      if(v?.sha===job.sha&&['PASS','FAIL'].includes(v?.verdict)&&Array.isArray(v.findings)){
        const reviewed=ledger.review(job.ticket,{reviewer:job.reviewer,sha:job.sha,verdict:v.verdict,receiptId:job.turnId,findings:v.findings});result={turnId:job.turnId,ticket:job.ticket,v,reviewed};
        if(v.verdict==='PASS'){
          const ver=db.prepare('SELECT meta_json FROM d21_versions WHERE ticket=? AND sha=?').get(job.ticket,job.sha) as any;
          const range=JSON.parse(ver.meta_json).range;
          for(const commit of range.commits){const found=spawnSync('/usr/bin/git',['merge-base','--is-ancestor',commit,'HEAD'],{cwd:c.work,env:gitEnv});if(found.status!==0)shell(c.work,['cherry-pick','-x',commit]);}
          const check=await h.git.checkMerge(c.work,range,'d21-s-integration');
          if(!check.pass)throw Error('actual review merge check failed');
          const integrationSha=shell(c.work,['rev-parse','HEAD']);ledger.markIntegrated(job.ticket,job.sha,integrationSha);result.integration={check,integrationSha};
        }
      }
      reviewOutcomes.push(result);c.save('actual-reviews',reviewOutcomes);
    }
    while(Date.now()<nextEnd&&!h.links.fatal){
      await h.responses();
      for(const j of reviewJobs)await finishReview(j);
      if(await h.harvest(seam.requests[2].ticket))reviewJobs.push(h.pendingReview(seam.requests[2].ticket));
      if(await h.harvest(unknown.ticket))reviewJobs.push(h.pendingReview(unknown.ticket));
      const a=store.turn(queued.turnId),b=store.turn(newTurnId);
      const workerDone=a?.status==='completed'&&b?.status==='completed'&&reviewJobs.length===3&&reviewOutcomes.length===3;
      if(workerDone&&!deliveryGate){
        const allIntegrated=ledger.listTickets().every(t=>t.state==='integrated');
        if(!allIntegrated)break; // no false positive or unapproved additional rework
        const head=shell(c.work,['rev-parse','HEAD']);
        const oracleBefore=JSON.parse(readFileSync(join(c.evidence,'prepare-frozen-mini-oracle.json'),'utf8'));
        expect(oracleBefore.digest).toBe(seam.miniOracleDigest);expect(sha(oracleBefore.source)).toBe(miniOracleDigest);
        // Private synthetic module behavior only; strip provider environment from oracle.
        const run=spawnSync('/usr/bin/python3',['-B','-I','-c',oracleBefore.source,c.work],{cwd:c.work,env:{PATH:'/usr/bin:/bin',HOME:c.hostHome,TMPDIR:c.root,PYTHONDONTWRITEBYTECODE:'1'},encoding:'utf8',timeout:15000,maxBuffer:256*1024});
        let checks:any=null;try{checks=JSON.parse(run.stdout);}catch{}
        const observed={pass:run.status===0&&Array.isArray(checks)&&checks.length===9&&checks.every((x:any)=>x.pass),status:run.status,checks,stderr:run.stderr,oracleDigest:miniOracleDigest,integrationSha:head};
        ledger.recordOracle(head,observed);deliveryGate=ledger.canDeliver({integrationSha:head,oracle:true});
        c.save('mini-oracle-and-delivery-gate',{observed,deliveryGate});
        if(!deliveryGate.ready)break;
        const notification=store.queuedTurns(seam.leadId).find(t=>t.source_kind==='notification');
        if(!notification)break;
        reportTurnId=notification.turn_id;
        h.links.leadReportContext='宿主系统事件：目前三个候选全部经过真实指定独立复核、集成和九项客观小场景测试；请基于这份事实汇报实际交付，不发起任何新委派，不宣称未验证内容。'+JSON.stringify({integrationCommit:head,artifacts:deliveryGate.tickets,oracle:observed,originalUnknownTurn:unknown.turnId,originalUnknownNeverResent:true})+'。仅返回精确 JSON {"status":"DELIVERED","integrationSha":"'+head+'","summary":"实际交付汇报"}。';
        h.links.allowLeadReport=true;h.links.leadReportTurnId=reportTurnId;
        const awakenedLead=h.tasks.enqueueHost(seam.leadId,notification.client_input_id,parseInput(notification.input_ref),'notification',true);expect(awakenedLead.duplicate).toBe(true);
        h.record('original-owner-report-awakened',{originalNotification:reportTurnId,integratedHead:head});
      }
      if(reportTurnId&&!leadSummary){
        const row=store.turn(reportTurnId);
        if(row?.status==='completed'&&row.run_id){
          const head=shell(c.work,['rev-parse','HEAD']);
          const text=store.items(seam.leadId,{limit:1000}).filter((i:any)=>i.turnId===reportTurnId&&i.type==='assistant_message').map((i:any)=>i.payload?.text??'').at(-1)??'';
          let v:any=null;try{v=JSON.parse(String(text).trim().replace(/^```(?:json)?\s*|\s*```$/g,''));}catch{}
          leadSummary={turnId:reportTurnId,runId:row.run_id,verified:v?.status==='DELIVERED'&&v?.integrationSha===head,value:v,text};
          h.links.allowLeadReport=false;c.save('actual-lead-report',leadSummary);break;
        }
        if(row&&['failed','unknown','interrupted'].includes(row.status)){leadSummary={turnId:reportTurnId,verified:false,status:row.status};break;}
      }
      await delay(100);
    }
    expect(h.links.starts).toBeLessThanOrEqual(c.limit);
    const after=ledger.snapshot(),authorStarts=h.events.filter(x=>x.event==='native-start'&&[queued.taskId,unknown.taskId].includes(x.taskId));
    const continued=store.turn(queued.turnId)?.status==='completed'&&store.turn(newTurnId)?.status==='completed'&&authorStarts.length===2&&authorStarts[0].taskId===queued.taskId&&authorStarts[1].taskId===unknown.taskId;
    expect(store.turn(unknown.turnId)?.status).toBe('unknown');
    expect(after.requests.length).toBe(seam.snapshot.requests.length);
    expect(after.tickets.length).toBe(seam.snapshot.tickets.length);
    const remainingParentNotifications=store.queuedTurns(seam.leadId).filter(t=>t.source_kind==='notification').map(t=>t.turn_id);
    // Team work queues themselves must clear; original result notifications are retained
    // and counted separately, never silently canceled to manufacture a full closeout.
    const teamQueueClear=!after.queue.some((q:any)=>['queued','active','unknown'].includes(q.state));
    const deliveryAccepted=!!deliveryGate?.ready&&!!leadSummary?.verified;
    report={...report,continuedQueue:continued,allDelivery:continued&&teamQueueClear&&deliveryAccepted&&remainingParentNotifications.length===0,deliveryAccepted,teamQueueClear,remainingParentNotifications,started:h.links.starts,postContinue:after,oldOriginalStillUnknown:store.turn(unknown.turnId),continuedOriginal:store.turn(newTurnId),queuedActual:store.turn(queued.turnId),reviewOutcomes,reviewJobs,deliveryGate,leadSummary,continuedDisposition:disposition,actualStartOrder:authorStarts,issues:remainingParentNotifications.length?['Original parent result notifications retained; do not confuse candidate current delivery with complete native notification drain.']:[]};
    c.save('continued-result',report);
    if(!continued)throw Error('actual post-continue queue not fully executed within frozen phase limit');
  }catch(e){report.issues.push(String(e));c.save('red',report);throw e;}
  finally{
    h.links.stopping=true;h.stopLive();await h.co.close();await h.runs.closeAll();
    const finalProof:any[]=[];
    for(const row of nativeRows(db,store)){
      if(row?.owner_instance_id!==hostId||!row.pid||!row.process_started_at)continue;
      finalProof.push({runId:row.run_id,taskId:row.task_id,state:c.processes.state({pid:row.pid,startedAt:row.process_started_at}),drained:await h.runs.drainNativeGroup(row.run_id)});
    }
    c.save('cleanup',{starts:h.links.starts,launches:h.links.launches,proof:finalProof,ledger:ledger.snapshot()});db.close();
  }
}
it('D21-S actual controlled team flow crash/reopen, no unknown resend, explicit continue',async()=>{const c=context();if(c.phase==='prepare')await prepare(c);else await restore(c);},600000);
