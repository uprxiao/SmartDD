// D22-S1: D22 unified loop with a frozen controlled scenario; same entry for start and continue.
import Database from 'better-sqlite3';
import {it,expect} from 'vitest';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,realpathSync,existsSync,lstatSync,readdirSync} from 'node:fs';
import {join,resolve,relative} from 'node:path';
import {createServer} from 'node:http';
import {execFile,execFileSync,spawnSync} from 'node:child_process';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService} from '@main/core/agent/agent-task-service';
import {DelegationService} from '@main/core/agent/delegation-service';
import {GitWorkspaces} from '@main/core/agent/git-workspaces';
import {DRIVERS} from '@main/core/agent/registry';
import {MacProcessIdentityReader} from '@main/core/applications/process-identity';
import {D22Ledger,PLAN_SCHEMA,DELEGATE_SCHEMA,SUBMIT_WORK_SCHEMA,SUBMIT_REVIEW_SCHEMA} from '../D22/plan-ledger.mjs';
import {HostState,reconcileRelations} from '../D22/host-state.mjs';
import {runReviewSnapshot} from '../D22/preflight/runtime-policy.mjs';
import {reviewScope} from '../D22/review-scope.mjs';
import {prepareMethods,setupNative,node,versions} from '../D22/native-config.mjs';

const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const sha=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
const iso=()=>new Date().toISOString();
const gitBin='/Library/Developer/CommandLineTools/usr/bin/git';
const env0={PATH:'/Library/Developer/CommandLineTools/usr/bin:/usr/bin:/bin',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'D22 host',GIT_AUTHOR_EMAIL:'host@d22.invalid',GIT_COMMITTER_NAME:'D22 host',GIT_COMMITTER_EMAIL:'host@d22.invalid',GIT_TERMINAL_PROMPT:'0'};
const shell=(cwd:string,args:string[])=>execFileSync(gitBin,args,{cwd,env:{...env0,HOME:cwd},encoding:'utf8',timeout:20000,maxBuffer:8*1024*1024}).trim();
const within=(p:string,allowed:string[])=>allowed.some(x=>p===x||p.startsWith(x.replace(/\/\*\*$/,'')+'/'));
const d21=resolve(import.meta.dirname,'../D21'),fixture=join(import.meta.dirname,'fixture'),spec=readFileSync(join(fixture,'spec.md'),'utf8'),specDigest=sha(spec);
const fixturePlan=JSON.parse(readFileSync(join(fixture,'plan.json'),'utf8'));
const [fixtureA,fixtureB,fixtureC]=fixturePlan.tickets.map((t:any)=>t.ticket);
if(fixturePlan.tickets.length!==3)throw Error('three ticket fixture required');
const allAC=[...spec.matchAll(/^\| (AC\d\d) \|/gm)].map(x=>x[1]);
const terminal=new Set(['completed','failed','unknown','interrupted','canceled']);
const prompt='你是受控恢复专项的真实负责人。用户已确认下列小型隔离业务与冻结三票计划；本专项不测试自主拆分。只调用 wy_start_fixture 一次，宿主将使用当前真实 active Run 身份登记已冻结的三个作者委派。不要自行写代码或修改文件，不自行重新计划。初轮调用成功后简洁结束，等待宿主事实事件，不轮询。恢复后的后续轮可调用 wy_status 查询，当全部独立复核和最终 oracle 已通过时调用 wy_close_delivery，其他情况只简短说明等待。\n\n冻结业务（SHA256 '+specDigest+'）：\n'+spec;
it('D22 unified durable host-loop; all stages use the same driver',async()=>{
 const root=realpathSync(process.env.D22_ROOT!);
 if(!/^\/private\/tmp\/willyou-d22-[A-Za-z0-9._-]+$/.test(root))throw Error('private D22 root required');
 const op=process.env.D22_OP??'start',resuming=op==='continue',evidence=join(root,'evidence'),repo=join(root,'repository'),work=join(root,'integration'),hostHome=join(root,'host-home'),oracleDir=join(fixture,'oracle');
 if(!['start','continue','status','pause'].includes(op))throw Error('invalid host operation');
 for(const p of [evidence,repo,work,hostHome,join(root,'homes')])mkdirSync(p,{recursive:true});
 const db=new Database(join(root,'ledger.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
 const init=!existsSync(join(evidence,'setup.json'));
 const scenario=JSON.parse(readFileSync(join(root,'scenario.json'),'utf8'));
 const h=new HostState(db,init?scenario:undefined);if(JSON.stringify(h.get('config'))!==JSON.stringify(scenario))throw Error('scenario drift');
 if(op==='status'||op==='pause'){if(op==='pause')h.operation('pause','operator pause');writeFileSync(join(evidence,'operation-status.json'),JSON.stringify(h.snapshot(),null,2));db.close();return;}
 if(init&&op!=='start'||!init&&op!=='continue')throw Error('start fresh, only continue an existing root');
 const cap=scenario.cap;if(scenario.mode!=='full'||!scenario.kill||scenario.controlledFixture!==true||!Number.isInteger(cap)||cap<1||cap>15)throw Error('controlled recovery and cap <=15 required');
 const readSaved=(n:string)=>existsSync(join(evidence,n))?JSON.parse(readFileSync(join(evidence,n),'utf8')):[];
 const sensitive=[process.env.RJMODEL_API_KEY,process.env.DEEPSEEK_API_KEY].filter(Boolean) as string[];sensitive.push(...sensitive.map(k=>Buffer.from(k).toString('base64')));
 const scrub=(x:any):any=>typeof x==='string'?sensitive.reduce((s,k)=>s.split(k).join('[REDACTED]'),x):Array.isArray(x)?x.map(scrub):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).filter(([k])=>!['env','authorization','token','thinking','reasoning'].includes(k.toLowerCase())).map(([k,v])=>[k,scrub(v)])):x;
 const save=(n:string,x:any)=>writeFileSync(join(evidence,n),JSON.stringify(scrub(x),null,2)+'\n');
 const events:any[]=readSaved('events.json'),calls:any[]=readSaved('calls.json'),usage:any[]=readSaved('usage.json'),approvals:any[]=readSaved('approvals.json'),launches:any[]=readSaved('native-launches.json'),integrations:any[]=readSaved('integrations.json'),inputRows:any[]=readSaved('lead-inputs.json');
 const record=(kind:string,data:any={})=>{const row={at:iso(),event:kind,...scrub(data)};h.event(kind,scrub(data));events.push(row);save('events.json',events);if(!['dispatch','method'].includes(kind))console.info('[D22]',kind,JSON.stringify(scrub(data)).slice(0,550));};
 const reviewMetadata=JSON.parse(readFileSync(join(fixture,'review-test-scope.json'),'utf8'));
 if(reviewMetadata.oracleSourceSHA256!==sha(readFileSync(join(oracleDir,'test_acceptance.py'))))throw Error('frozen review scope oracle source drift');
 let cfg={...JSON.parse(readFileSync(join(d21,'team.json'),'utf8')),projectId:'d22-'+scenario.id,teamId:'d22-team',workId:'d22-work-'+scenario.id,planRevision:'r1',specDigest,planRules:{requiredAC:scenario.requiredAC??allAC,maxAcceptance:10,maxFiles:6,serialRationale:true},hostFilledFields:['requestKey','profileId','profileRevision','model','access','workspaceMode','reviewer','outputs','acceptance','dependencies'],reviewTestCommands:[['-m','unittest','discover','-s','tests']],reviewScopeMetadata:reviewMetadata};
 if(scenario.leadOverride)cfg.members=cfg.members.map((m:any)=>m.role==='lead'?{...m,...scenario.leadOverride}:m);
 const ledger=init?new D22Ledger(db,cfg):new D22Ledger(db),config=ledger.config();
 const lead=ledger.members().find((m:any)=>m.role==='lead')!;
 if(init){
  db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(config.projectId,'D22 local synthetic repairs',Date.now(),Date.now());
  shell(repo,['init','-b','main']);writeFileSync(join(repo,'spec.md'),spec);writeFileSync(join(repo,'.gitignore'),'__pycache__/\n*.pyc\n*.sqlite\n*.sqlite-*\n');
  shell(repo,['add','--','spec.md','.gitignore']);shell(repo,['commit','-m','D22 frozen requirements']);shell(repo,['worktree','add','-b','d22-integration',work]);
  db.prepare('INSERT INTO project_dirs(id,project_id,label,path,created_at,updated_at) VALUES(?,?,?,?,?,?)').run('d22-dir',config.projectId,'isolated integration',work,Date.now(),Date.now());
 }
 const baseline=shell(repo,['rev-parse','HEAD']),store=new AgentStore(db),processes=new MacProcessIdentityReader(realpathSync(resolve('out/native/willyou-process-identity'))),birth=processes.read(process.pid);
 if(!birth)throw Error('host identity missing');
 const hostId='d22-'+randomUUID(),runs=new AgentRunService({store,drivers:DRIVERS,processes,host:{instanceId:hostId,pid:process.pid,startedAt:birth.startedAt}});
 // Classify original orphaned runs before constructing new task/coordinator listeners.
 function m14Snapshot(){return {
  turns:db.prepare("SELECT * FROM agent_turns ORDER BY accepted_at,rowid").all(),
  delegations:db.prepare("SELECT * FROM agent_delegations ORDER BY created_at,rowid").all(),
  attempts:db.prepare("SELECT * FROM agent_delegation_attempts ORDER BY created_at,rowid").all(),
  workspaces:db.prepare("SELECT * FROM agent_workspaces ORDER BY rowid").all(),
  bindings:db.prepare("SELECT * FROM agent_bindings ORDER BY rowid").all(),
  reviewJobs:db.prepare("SELECT * FROM d22_review_jobs ORDER BY rowid").all(),
 };}
 let priorRecovery:any=null;
 if(resuming){
  const seam=h.get('crashSeam');if(!seam)throw Error('persisted crash seam required');
  h.operation('pause','reopen awaiting explicit simulated continue');if(!ledger.state().paused)ledger.pause('reopen awaiting explicit simulated continue');
  if(processes.state(seam.birth)!=='stopped')throw Error('original host not stopped');
  const before=h.snapshot(),prior=m14Snapshot(),oldRows=seam.ownedRuns as any[],drains=[];
  for(const r of oldRows){
   if(!r.pid||!r.process_started_at)throw Error('missing pre-crash process identity');
   const b={pid:r.pid,startedAt:r.process_started_at},q=ledger.queueRow(r.task_id);
   if(q?.state==='active')ledger.markUnknown(r.task_id,'old owner interrupted');
   const initial=processes.ownedGroup(b);if(!initial)throw Error('old group identity unknown');
   if(processes.state(b)==='running'){
    if(!initial.processes.some((x:any)=>x.pid===b.pid&&x.startedAt===b.startedAt))throw Error('old group not verified');
    process.kill(b.pid,'SIGTERM');const until=Date.now()+3000;while(processes.state(b)==='running'&&Date.now()<until)await delay(50);
    if(processes.state(b)==='running'){const again=processes.ownedGroup(b);if(!again?.processes.some((x:any)=>x.pid===b.pid&&x.startedAt===b.startedAt))throw Error('old identity changed');process.kill(b.pid,'SIGKILL');}
   }
   if(!await runs.drainNativeGroup(r.run_id)||processes.state(b)!=='stopped')throw Error('prior process not drained');
   drains.push({runId:r.run_id,taskId:r.task_id,pid:r.pid,startedAt:r.process_started_at,initialGroupState:initial.state,finalGroupState:processes.ownedGroup(b)?.state,processStopped:true,drained:true});
  }
  const orphaned=store.recoverOrphanRuns(hostId);
  const unknown=(db.prepare("SELECT * FROM agent_turns WHERE status='unknown'").all() as any[]).filter(t=>oldRows.some(r=>r.run_id===t.run_id));
  for(const tr of unknown)h.terminal(tr.turn_id,'unknown');
  if(unknown.length!==1||unknown[0].turn_id!==seam.author.turnId)throw Error('expected exactly the interrupted author turn unknown');
  const after=h.snapshot(),settled=m14Snapshot(),accepted=settled.turns.filter((t:any)=>t.status==='accepted');
  if(!accepted.some((t:any)=>t.turn_id===seam.pendingReview.turn_id)||!accepted.some((t:any)=>t.turn_id===seam.queuedAuthorTurn.turn_id))throw Error('original accepted review/author turn lost');
  priorRecovery={seam,before,prior,after,settled,accepted,unknown,drains,orphaned};
  save('recovery-classified.json',priorRecovery);
 }
 const tokens=new Map<string,string>(),methods=new Map<string,any>(),active=new Map<string,any>();
 let fatal:string|null=null,stopping=false,parentId:string=h.get('parentId')??'',controlledPromise:Promise<any>|null=null,peak=0,queuePeak=0;
 const pendingApprovals=new Set<string>();
 const gitHead=()=>shell(work,['rev-parse','HEAD']);
 const memberFor=(id:string)=>{const t=store.task(id);if(!t)throw Error('task missing');return ledger.member(JSON.parse(t.selection_json).profileId);};
 const ticketFor=(id:string)=>ledger.listTickets().find((t:any)=>t.taskId===id);
 const reviewFor=(id:string)=>db.prepare('SELECT * FROM d22_review_jobs WHERE task_id=?').get(id) as any;
 const profile=(id:string)=>{const m=ledger.member(id);if(!m)throw Error('unknown member');return {profileId:m.profileId,driverId:m.engine,name:m.profileId,revision:m.revision,available:m.available!==false,models:[m.model],trustedRead:m.engine==='codex-app-server'};};
 function methodFor(id:string){let m=methods.get(id);if(!m){m=prepareMethods(root,memberFor(id),id);methods.set(id,m);}return m;}
 function context(runId:string,requireTurn=true){const r=runs.active(runId),row=store.run(runId);if(!r||r.closing||(requireTurn&&!r.turnId)||!row?.pid||!row.process_started_at||processes.state({pid:row.pid,startedAt:row.process_started_at})!=='running')throw Error('E_CALLER: actual active Run required');return {run:{runId,taskId:r.taskId},signal:new AbortController().signal} as any;}
 function caller(ctx:any){return {projectId:store.task(ctx.run.taskId)?.project_id,teamId:config.teamId,workId:config.workId,planRevision:config.planRevision,profileId:memberFor(ctx.run.taskId).profileId,runId:ctx.run.runId,taskId:ctx.run.taskId};}
 function status(){return {plan:ledger.currentPlan(),tickets:ledger.listTickets().map((t:any)=>({ticket:t.ticket,state:t.state,version:t.version,sha:t.sha,memberId:t.memberId,dependencies:t.contract.dependencies,failCount:t.failCount})),integration:gitHead(),oracle:h.get('oracle'),delivery:h.get('delivery')};}
 const baseToolsFor=(m:any)=>m.role==='lead'?[{name:'wy_targets',description:'查询冻结团队成员和能力范围。',inputSchema:{type:'object',properties:{},additionalProperties:false}},{name:'wy_plan',description:'提交计划；以冻结规则校验，不限定任务数量。PL1 全部 AC 必须覆盖；PL2 输出不重叠（有依赖关系的票除外）；PL3 依赖引用有效且无环；PL4 冻结作者与范围；PL5 单票最多 10 AC及 6 文件；PL6 有多作者但最大并行宽度为1时必须提供 rationale。新修订须给出原因。',inputSchema:PLAN_SCHEMA},...(scenario.mode==='plan'?[]:[{name:'wy_delegate',description:'委派当前已接受计划中的票；仅填 ticket 与自然语言 instructions，其余全部由宿主冻结。',inputSchema:DELEGATE_SCHEMA},{name:'wy_status',description:'当前计划、工作、复核及交付事实。',inputSchema:{type:'object',properties:{},additionalProperties:false}},{name:'wy_request_recheck',description:'仅当宿主最终 oracle 存在真实未通过 AC 时，选择当前已集成且覆盖该 AC 的票进行独立重新复核；不伪造 FAIL。',inputSchema:{type:'object',properties:{ticket:{type:'string'},ac:{type:'string'},reason:{type:'string'}},required:['ticket','ac','reason'],additionalProperties:false}},{name:'wy_close_delivery',description:'最终交付申请。只在所有当前票集成、oracle达标时接受。',inputSchema:{type:'object',properties:{summary:{type:'string'}},required:['summary'],additionalProperties:false}}])]:m.role==='author'?[{name:'wy_submit_work',description:'真实提交当前 HEAD Git SHA 与自测执行摘要。宿主独立核对提交/文件/测试；最终文本不能作为提交。',inputSchema:SUBMIT_WORK_SCHEMA}]:m.role==='reviewer'?[{name:'wy_submit_review',description:'指定当前 SHA 的独立复核结果 PASS/FAIL/BLOCKED；FAIL 的每项必须有 AC 或可复验证据。最终文本不能作为审核。',inputSchema:SUBMIT_REVIEW_SCHEMA},{name:'wy_review_test',description:'宿主运行精确 Git 快照测试，受保护 worktree 只读。',inputSchema:{type:'object',properties:{sha:{type:'string'}},required:['sha'],additionalProperties:false}}]:[];
 const toolsFor=(m:any)=>m.role==='lead'?[{name:'wy_start_fixture',description:'One-time controlled test: register the frozen three-ticket plan and its actual M14 delegations using this real active leader Run. Do not resend unknown results.',inputSchema:{type:'object',properties:{},additionalProperties:false}},...baseToolsFor(m).filter((t:any)=>['wy_status','wy_close_delivery'].includes(t.name))]:baseToolsFor(m);
 async function acceptDelegate(ctx:any,args:any){
  const prepared=ledger.prepareDelegate(args,caller(ctx));if(prepared.action==='query-original')throw Error('E_UNKNOWN_ORIGINAL: only query original');
  if(prepared.action==='reuse-original')return prepared.receipt;
  const c=prepared.contract;
  const text='冻结交接合同：'+JSON.stringify(c)+'\n按该票实际工作范围读取 spec.md，使用原生工具编写真实行为测试、实现、运行测试、提交自己的 Git commit（仅当前私有 worktree、不可网络/部署/写他人文件）。提交后必须调用 wy_submit_work，commit=当前真实 HEAD，tests=实际自测命令及结果，不要只在最终文本汇报。'+args.instructions;
  const raw={requestKey:c.requestKey,profileId:c.profileId,profileRevision:c.profileRevision,model:c.model,title:c.title.slice(0,120),access:c.access,workspaceMode:c.workspaceMode,instructions:text};
  const receipt=await co.call(ctx,'wy_delegate',raw,ctx.signal);const t=ledger.accept(c.requestKey,receipt);ledger.enqueue(t.memberId,t.taskId,'author',t.ticket);co.userContinued(t.taskId);
  record('accepted',{ticket:t.ticket,member:t.memberId,taskId:t.taskId,contract:c,receipt,requestRaw:raw});return receipt;
 }
 function actualRange(t:any,commit:string){
  const w=git.workspace(t.taskId);if(!w||w.state!=='ready'||shell(w.path,['rev-parse','HEAD'])!==commit||shell(w.path,['status','--porcelain'])!=='')throw Error('E_COMMIT: clean current HEAD required');
  const base=w.base_commit!;const commits=shell(w.path,['rev-list','--reverse',base+'..'+commit]).split('\n').filter(Boolean),files=shell(w.path,['diff','--name-only',base,commit]).split('\n').filter(Boolean);
  if(!commits.length||!files.length||files.some(f=>!within(f,t.contract.outputs)))throw Error('E_SCOPE: actual full commit lineage outside contract');
  for(const f of files){const p=join(w.path,f);if(existsSync(p)&&lstatSync(p).isSymbolicLink())throw Error('E_SCOPE: symlink');}
  const authors=commits.map(c=>({sha:c,author:shell(w.path,['show','-s','--format=%an',c]),message:shell(w.path,['show','-s','--format=%s',c])}));
  if(!authors.some(a=>a.author===t.memberId))throw Error('E_COMMIT: actual author missing');
  return {branch:w.branch,base,head:commit,commits,files,summary:shell(w.path,['diff','--stat',base,commit]),authors};
 }
 function reviewTest(j:any,t:any){
  const authorPath=git.workspace(t.taskId)!.path,treePaths=shell(authorPath,['ls-tree','-r','--name-only',j.sha]).split('\n').filter(Boolean);
  const scopeDecision=reviewScope({ticket:t.ticket,plan:ledger.currentPlan(),treePaths,requiredAC:t.contract.acceptance,metadata:config.reviewScopeMetadata});
  const result=runReviewSnapshot({root,authorPath,sha:j.sha,selectedAC:scopeDecision.selected,oracleDir,reviewTestCommands:config.reviewTestCommands});
  return {...result,scopeDecision};
 }
 async function closeDelivery(summary:string,turnId:string|null,actor?:any){
  const all=ledger.listTickets(),p=ledger.currentPlan();if(!p||!p.tickets.every((x:any)=>all.some((t:any)=>t.ticket===x.ticket&&t.state==='integrated')))throw Error('E_REVIEW_REQUIRED: planned tickets not all integrated');
  const gate=ledger.canDeliver({integrationSha:gitHead(),requiredTickets:p.tickets.map((t:any)=>t.ticket),oracle:true});if(!gate.ready||ledger.snapshot().queue.some((q:any)=>['active','queued','unknown'].includes(q.state)))throw Error('E_REVIEW_REQUIRED: '+JSON.stringify(gate.blockers));
  if(!summary.trim())throw Error('summary required');
  const current=[];for(const t of all){const range=actualRange(t,t.sha),check=await git.checkMerge(work,range,'d22-integration');if(!check.pass)throw Error('E_MERGE_CURRENT');current.push({taskId:t.taskId,integrated:t.state==='integrated',verified:check.pass,sha:t.sha});}
  const nonLeadRuns=db.prepare('SELECT run_id,task_id,pid,process_started_at FROM capability_runs WHERE task_id!=? AND pid IS NOT NULL').all(parentId) as any[];
  for(const r of nonLeadRuns)if(processes.state({pid:r.pid,startedAt:r.process_started_at})!=='stopped'||!await runs.drainNativeGroup(r.run_id))throw Error('E_LEASE: exact child/reviewer group not drained');
  const checked= db.transaction(()=>{
    const checks=reconcileRelations(db,current);
    const relations=(db.prepare('SELECT request_key,child_task_id,delivery_state FROM agent_delegations').all() as any[]).map(r=>({requestKey:r.request_key,childTaskId:r.child_task_id,deliveryState:r.delivery_state}));
    const realActor=actor??h.get('controlledActor');if(!realActor)throw Error('E_CALLER: no controlled actor receipt');
    const delivery={...ledger.closeDelivery({integrationSha:gitHead(),summary,caller:realActor,relations,originalProcessesDrained:true}),turnId};
    h.set('relationReconcile',checks);h.set('delivery',delivery);return {checks,delivery};
  })();
  save('terminal-reconcile.json',checked.checks);record('delivery',checked.delivery);return checked.delivery;
 }
 const server=createServer(async(req,res)=>{
  const send=(x:any)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(scrub(x)));};
  try{
   const runId=[...tokens].find(([,token])=>req.headers.authorization==='Bearer '+token)?.[0];if(!runId||req.method!=='POST')throw Error('E_CALLER');
   let body='';for await(const b of req){body+=b;if(body.length>256000)throw Error('too large');}
   const {method,params}=JSON.parse(body),ctx=context(runId,method!=='tools/list'),m=memberFor(ctx.run.taskId);
   if(method==='tools/list')return send({result:{tools:toolsFor(m)}});
   if(method!=='tools/call')throw Error('unsupported');
   const name=params.name,args=params.arguments??{},turnId=runs.active(runId)?.turnId!;
   const row:any={at:iso(),source:'native',runId,taskId:ctx.run.taskId,member:m.profileId,turnId,name,args,accepted:false};calls.push(row);
   try{
    if(!toolsFor(m).some(t=>t.name===name))throw Error('E_CALLER: role capability');
    let value:any;
    if(name==='wy_start_fixture'){
      if(h.get('controlledAccepted'))value={alreadyRegistered:true,status:status()};
      else {if(h.get('controlledStarted'))throw Error('E_UNKNOWN_ORIGINAL: query status only');
       h.set('controlledStarted',true);h.set('controlledActor',caller(ctx));const p=ledger.submitPlan(fixturePlan,caller(ctx));record('controlled-plan',p);
       const receipts=[];for(const t of fixturePlan.tickets){receipts.push(await acceptDelegate(ctx,{ticket:t.ticket,instructions:'按冻结小票完成实现和实际自测。使用本票授权文件，在当前实际 worktree 提交并调用结构化工具。不要实现其他票。'}));}
       h.set('controlledAccepted',true);value={plan:p,receipts};record('controlled-registration-complete',{tickets:fixturePlan.tickets.map((t:any)=>t.ticket)});
      }
    }else if(name==='wy_targets')value={targets:ledger.members().filter((x:any)=>x.role!=='outsider').map((x:any)=>({profileId:x.profileId,role:x.role,description:x.description,scope:x.scope,access:x.access,reviewer:x.reviewer,model:x.model}))};
    else if(name==='wy_plan')value=ledger.submitPlan(args,caller(ctx));
    else if(name==='wy_delegate')value=await acceptDelegate(ctx,args);
    else if(name==='wy_status')value=status();
    else if(name==='wy_request_recheck'){
      const t=ledger.readTicket(args.ticket),o=h.get('oracle');
      const errors=o?.failed??[],has=errors.some((x:any)=>JSON.stringify(x).includes(args.ac));
      if(!t||!t.contract.acceptance.includes(args.ac)||!o||o.integrationSha!==gitHead()||!has||!args.reason?.trim())throw Error('E_ORACLE_EVIDENCE');
      const invalidated=ledger.requestReReview(t.ticket,{ac:args.ac,reason:args.reason,oracle:o.integrationSha});value={ticket:t.ticket,invalidated,sha:t.sha};
    }else if(name==='wy_close_delivery')value=h.get('delivery')??await closeDelivery(args.summary,turnId,caller(ctx));
    else if(name==='wy_submit_work'){
      const t=ticketFor(ctx.run.taskId);if(!t)throw Error('E_CALLER');const range=actualRange(t,args.commit);
      value=h.receipt(turnId,name,args,()=>ledger.submitWork(t.ticket,args,caller(ctx),{head:range.head,changedPaths:range.files,range,authorCommitted:true,authorCommits:range.authors,turnId,runId}));
      record('work-submitted',{ticket:t.ticket,commit:args.commit,receipt:value});
    }else if(name==='wy_submit_review'){
      const j=reviewFor(ctx.run.taskId);if(!j||j.sha!==args.sha)throw Error('E_STALE_VERSION');
      value=h.receipt(turnId,name,args,()=>ledger.submitReview(j.ticket,args,caller(ctx),{receiptId:turnId}));record('review-submitted',{ticket:j.ticket,sha:j.sha,verdict:args.verdict,receipt:value});
    }else if(name==='wy_review_test'){const j=reviewFor(ctx.run.taskId),t=j&&ledger.readTicket(j.ticket);if(!j||j.sha!==args.sha||t.sha!==j.sha)throw Error('E_STALE_VERSION');value=reviewTest(j,t);}
    row.accepted=true;row.result=value;save('calls.json',calls);send({result:value});
   }catch(e){row.error=String((e as Error).message);save('calls.json',calls);send({error:row.error});}
  }catch(e){send({error:String((e as Error).message)});}
 });
 await new Promise<void>((r,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',r)});const port=(server.address() as any).port;
 const tasks=new AgentTaskService({store,runs,profileDriver:id=>profile(id).driverId,resolveLaunch:async({profileId,taskId,cwd})=>{
  const id=taskId!,m=ledger.member(profileId),method=methodFor(id);
  const native=setupNative({root,repoRoot:repo,member:m,taskId:id,cwd,methodInfo:method,allowGitMetadata:join(repo,'.git'),oraclePath:oracleDir});
  launches.push({taskId:id,member:profileId,driverId:native.driverId,version:native.executable.version,cwd,stateRoot:native.stateRoot,methods:method.rows,sandboxProof:native.sandboxProof});save('native-launches.json',launches);
  const {integration,sandboxProof,...launch}=native;
  return {...launch,integrate:async({runId})=>{
   const token=randomBytes(32).toString('hex');tokens.set(runId,token);sensitive.push(token);
   const args=[join(import.meta.dirname,'../D22/mcp-stdio.mjs'),'http://127.0.0.1:'+port+'/rpc',token];
   const x:any={...integration};
   if(m.engine==='codex-app-server')x.extraArgs=['-c','mcp_servers.d22={command='+JSON.stringify(node)+',args='+JSON.stringify(args)+',default_tools_approval_mode="approve",startup_timeout_sec=10,required=true}'];
   else x.mcpServers={d22:{type:'stdio',command:node,args}};
   return x;
  }};
 }});
 const command=(cwd:string,cmd:string,args:readonly string[],timeoutMs=30000,opt:any={})=>new Promise<any>(r=>execFile(cmd==='git'||cmd==='/usr/bin/git'?gitBin:cmd,[...args],{cwd,env:{...env0,HOME:hostHome},encoding:'utf8',timeout:timeoutMs,signal:opt.signal,maxBuffer:8*1024*1024},(e,stdout,stderr)=>r({code:e?(typeof e.code==='number'?e.code:-1):0,stdout,stderr})));
 const git=new GitWorkspaces({store,home:hostHome,command});
 const co=new DelegationService({store,runs,tasks,git,roots:id=>[git.workspace(id)?.path??store.task(id)?.cwd??work],profile,profiles:()=>ledger.members().map((m:any)=>profile(m.profileId)),project:()=>({id:config.projectId,name:'D22 repair'}),maxChildren:12});
 const originalWork=(co as any).work.bind(co);(co as any).work=async()=>{if(!h.runnable()||ledger.state().paused)return;return originalWork();};
 const create=(m:any,title:string,cwd=work)=>tasks.create({projectId:config.projectId,dirId:cwd===work?'d22-dir':null,cwd,title,profileId:m.profileId,model:m.model,tier:'ask'}).taskId;
 if(init){parentId=create(lead,'D22 lead');h.set('parentId',parentId);co.setMode(parentId,true);}
 const originalEnqueue=tasks.enqueueHost.bind(tasks);
 tasks.enqueueHost=(id:string,key:string,text:string,source:any,wake=false,parentTurnId?:string|null)=>{
  if(id===parentId){
   if(source==='notification'&&key.startsWith('result-')){
    record('m14-original-notification',{key,text});
    // Preserve the actual original notification input as a non-waking receipt; a batched gate event is sent only when meaningful.
    text='宿主子任务候选结果事件：'+key+'；尚未完成独立审核及集成。';
    wake=false;
   }
   inputRows.push({at:iso(),key,source,text});save('lead-inputs.json',inputRows);
  }
  return originalEnqueue(id,key,text,source,wake,parentTurnId);
 };
 const notify=(key:string,kind:string,data:any)=>{
  if(scenario.mode!=='full')return;
  const txt='宿主系统事件：'+JSON.stringify({kind,...data})+'。不是新的真人授权。';
  const receipt=tasks.enqueueHost(parentId,key,txt,'notification',true);
  return receipt;
 };
 const originalPrepare=(co as any).prepareChild.bind(co),originalStart=(co as any).startChild.bind(co),originalVerify=(co as any).verifyMerges.bind(co),originalDispatch=co.beforeDispatch.bind(co);
 (co as any).prepareChild=async(row:any)=>{
  if(stopping||fatal||!h.runnable()||ledger.state().paused)return;
  const t=ticketFor(row.child_task_id);if(!t||!ledger.ready(t.ticket).ready)return;
  if(!git.workspace(t.taskId)){const target=JSON.parse(row.target_json),current=gitHead();if(target.baseCommit!==current){target.baseCommit=current;target.startHead=current;db.prepare('UPDATE agent_delegations SET target_json=? WHERE delegation_id=?').run(JSON.stringify(target),row.delegation_id);row={...row,target_json:JSON.stringify(target)};}}
  await originalPrepare(row);
 };
 (co as any).startChild=async(row:any)=>{
  if(stopping||fatal||!h.runnable()||ledger.state().paused)return;
  const t=ticketFor(row.child_task_id);if(!t||!ledger.ready(t.ticket).ready||git.workspace(t.taskId)?.state!=='ready')return;
  if(!h.get('recovered')){
   if(t.ticket===fixtureC)return;
   if(t.ticket===fixtureB){
    const rj=db.prepare("SELECT * FROM d22_review_jobs WHERE ticket=? AND state='queued'").get(fixtureA) as any,ct=ledger.readTicket(fixtureC);
    const ca=ct&&db.prepare("SELECT a.* FROM agent_delegation_attempts a JOIN agent_delegations d ON d.delegation_id=a.delegation_id WHERE d.child_task_id=? ORDER BY a.ordinal DESC LIMIT 1").get(ct.taskId) as any;
    if(!h.get('controlledAccepted')||store.turn(h.get('firstTurn'))?.status!=='completed'||!rj||store.turn(rj.turn_id)?.status!=='accepted'||ledger.queueRow(rj.task_id)?.state!=='queued'||!ct||ledger.queueRow(ct.taskId)?.state!=='queued'||!ca?.child_turn_id||store.turn(ca.child_turn_id)?.status!=='accepted'||git.workspace(ct.taskId)?.state!=='ready')return;
   }
  }
  if(!ledger.admit(t.taskId))return;
  await originalStart(row);
 };
 (co as any).verifyMerges=async(id:string,attentionOnly=false)=>{if(!ledger.listTickets().every((t:any)=>t.state==='integrated'||t.state==='fault'))return;return originalVerify(id,attentionOnly);};
 co.readOnly=(id:string)=>memberFor(id)?.role!=='author';
 co.beforeDispatch=async(id:string)=>{
  if(stopping||fatal||!h.runnable()||ledger.state().paused)return false;
  if(!h.get('recovered')){
   if(reviewFor(id))return false;
   if(id===parentId&&store.queuedTurns(id)[0]?.client_input_id!=='d22-lead-initial')return false;
   if(ticketFor(id)?.ticket===fixtureC)return false;
  }
  if(id!==parentId){const q=ledger.queueRow(id);if(!q||!ledger.admit(id))return false;}
  const next=store.queuedTurns(id)[0];
  if(!next)return false;
  // For a smoke, the parent exists only as the real controlled M14 actor, not as a coordinating model.
  if(id===parentId&&scenario.mode==='smoke'&&next.client_input_id!=='d22-lead-initial')return false;
  const allowed=await originalDispatch(id);if(!allowed)return false;
  if(!h.reserve(next.turn_id,id,cap)){fatal='frozen stage/run native cap reached';return false;}return true;
 };
 const origContext=co.dispatchContext.bind(co);
 co.dispatchContext=(id:string)=>{
  if(id===parentId)return origContext(id);
  const t=ticketFor(id),j=reviewFor(id),method=methodFor(id);
  if(!t&&!j)return origContext(id);
  const candidate=t??ledger.readTicket(j.ticket),facts=t?{actualInputs:candidate.startInputs,authorizedOutputs:candidate.contract.outputs,worktree:git.workspace(id)?.path}:{currentCandidate:candidate.sha,author:candidate.memberId,scope:candidate.contract.outputs};
  // Install exact method text on first turn; rework includes same-conversation digest reference
  // only if an earlier native turn on this actual task completed and was sent the current full digest.
  const next=store.queuedTurns(id)[0]??(db.prepare("SELECT * FROM agent_turns WHERE task_id=? AND status='dispatching' ORDER BY accepted_at LIMIT 1").get(id) as any);const history=db.prepare('SELECT * FROM d22_methods WHERE task_id=? ORDER BY rowid').all(id) as any[];
  const currentBinding=(db.prepare("SELECT binding_id FROM capability_runs WHERE task_id=? AND state='active' ORDER BY started_at DESC LIMIT 1").get(id) as any)?.binding_id;
  const currentMethods=method.rows.map((x:any)=>({name:x.name,digest:x.digest}));
  const completed=history.find(x=>{const prior=JSON.parse(x.receipt_json);return currentBinding&&prior.bindingId===currentBinding&&JSON.stringify(prior.methods)===JSON.stringify(currentMethods)&&store.turn(x.turn_id)?.status==='completed';});
  const methodText=completed?'宿主此前已在本会话送达以下相同冻结方法 SHA：'+JSON.stringify(method.rows.map((x:any)=>({name:x.name,digest:x.digest}))) : method.instructions;
  const text=[origContext(id),'宿主本轮执行上下文：'+JSON.stringify(facts),methodText].filter(Boolean).join('\n');
  if(next)h.recordMethod(id,next.turn_id,text,{candidateDelivery:true,full:!completed,bindingId:currentBinding??null,methods:currentMethods,context:text});
  return text;
 };
 const stopLive=runs.onLive(({taskId,runId,event})=>{
  const m=memberFor(taskId);
  if(event.type==='turn.started'){
   const turnId=runs.active(runId)?.turnId??(db.prepare("SELECT turn_id FROM agent_turns WHERE task_id=? AND run_id=? ORDER BY accepted_at DESC LIMIT 1").get(taskId,runId) as any)?.turn_id;
   if(!turnId) {fatal='missing started M14 turn';return;}
   try{h.started(turnId,runId,event.nativeTurnId);}catch(e){fatal=String(e);return;}
   active.set(runId,{taskId,runId,member:m.profileId,turnId,started:Date.now()});peak=Math.max(peak,active.size);
   if([...active.values()].filter(x=>x.member===m.profileId).length>1)fatal='member concurrent overlap';
   record('native-start',{taskId,runId,turnId,member:m.profileId,driver:m.engine,model:m.model,nativeTurnId:event.nativeTurnId});
   if(taskId===parentId&&scenario.mode==='smoke'&&!controlledPromise&&!h.get('controlledAccepted')){
    controlledPromise=Promise.resolve().then(async()=>{const ctx=context(runId);h.set('controlledActor',caller(ctx));const p=ledger.submitPlan(scenario.plan,caller(ctx));record('controlled-plan',p);const result=await acceptDelegate(ctx,{ticket:scenario.plan.tickets[0].ticket,instructions:scenario.instructions});h.set('controlledAccepted',true);return result;});
    void controlledPromise.catch(e=>{fatal='controlled actor: '+String(e);});
   }
  }else if(event.type==='turn.completed'){
   const a=active.get(runId);active.delete(runId);if(a)h.terminal(a.turnId,event.status==='completed'?'completed':event.status==='unknown'?'unknown':'known-failed');
   record('native-terminal',{taskId,runId,member:m.profileId,nativeTurnId:event.nativeTurnId,status:event.status,error:event.error});
  }else if(event.type==='native'&&/tokenUsage|result/i.test(event.name)){const p:any=event.payload;if(p?.tokenUsage||p?.usage||p?.total_cost_usd!==undefined){usage.push({taskId,runId,member:m.profileId,name:event.name,payload:p.tokenUsage?{threadId:p.threadId,turnId:p.turnId,tokenUsage:p.tokenUsage}:{usage:p.usage,total_cost_usd:p.total_cost_usd,modelUsage:p.modelUsage}});save('usage.json',usage);}}
 });
 async function drain(id:string,runId:string){
  if(runs.active(runId))await runs.close(runId);const r=store.run(runId)!;
  const stopped=!!r?.pid&&!!r.process_started_at&&processes.state({pid:r.pid,startedAt:r.process_started_at})==='stopped',drained=await runs.drainNativeGroup(runId);
  if(!stopped||!drained)throw Error('physical drain unknown '+runId);
  const q=ledger.queueRow(id);if(q&&['active','unknown'].includes(q.state))ledger.release(id,{drained:true,processStopped:true,runId,pid:r.pid,processStartedAt:r.process_started_at});
  record('drained',{taskId:id,runId,stopped,drained});
 }
  async function respondApprovals(){
    for(const row of db.prepare("SELECT task_id FROM agent_requests WHERE status='pending'").all() as any[])for(const req of store.pendingRequests(row.task_id)){
      if(pendingApprovals.has(req.requestId))continue;pendingApprovals.add(req.requestId);
      const m=memberFor(row.task_id),task=store.task(row.task_id)!;const p:any=req.payload;
      const cmd=Array.isArray(p?.params?.command)?p.params.command.join(' '):String(p?.params?.command??p?.input?.command??'');
      // Native Git write permission only for the exact isolated author worktree; never broad shell/network or other paths.
      const cleanCmd=cmd&&!/[;&|<>$`\n]/.test(cmd.replace(/^\/bin\/(?:zsh|bash|sh)\s+-lc\s+/,'').replace(/\s*&&\s*/g,''));
      const gitOnly=cleanCmd&&/\bgit\s+(add|commit)\b/.test(cmd)&&!/(?:curl|wget|ssh|sudo|rm\s|push|reset|checkout|--global|--system|\/Users\/|\.\.\/|\/Applications\/)/i.test(cmd);
      const nativeCwd=p?.params?.cwd??task.cwd;const privateWork=git.workspace(row.task_id)?.path;
      const permit=m.role==='author'&&req.kind==='command_approval'&&!!gitOnly&&!!privateWork&&nativeCwd===task.cwd&&task.cwd.startsWith(root+'/');
      let result:any;
      if(m.engine==='claude-sdk'){
        const path=String(p?.input?.file_path??'');
        const edit=m.role==='author'&&req.kind==='file_approval'&&privateWork&&path.startsWith(privateWork+'/')&&within(relative(privateWork,path),ticketFor(row.task_id)?.contract.outputs??[]);
        const simpleBash=m.role==='author'&&req.kind==='command_approval'&&!!privateWork&&/^(?:python3?\s|git\s|ls(?:\s|$)|cat\s|sed\s|find\s|pwd$)/.test(cmd)&&!/(?:curl|wget|ssh|sudo|rm\s|push|reset|--global|\/Users\/|\.\.\/)/i.test(cmd);
        const readonlyGit=m.role==='reviewer'&&req.kind==='command_approval'&&/^git\s+(?:status|show|diff|log|rev-parse)(?:\s|$)/.test(cmd)&&!/[;&|<>$`\n]/.test(cmd)&&!/(?:--output|--ext-diff|--textconv|\/Users\/|\.\.\/)/i.test(cmd);
        const allowed=permit||edit||simpleBash||readonlyGit||p?.tool==='Read'&&path.startsWith(root+'/')&&(!path.includes('/oracle/'));
        result=allowed?{behavior:'allow',updatedInput:p.input}:{behavior:'deny',message:'D22 private scope only'};
      }else result={decision:permit?'accept':'decline'};
      await tasks.respond(row.task_id,req.requestId,req.revision,result).catch(e=>record('permission-error',{req:req.requestId,error:String(e)}));
      approvals.push({taskId:row.task_id,requestId:req.requestId,kind:req.kind,cmd,approved:result.decision==='accept'||result.behavior==='allow'});save('approvals.json',approvals);record('permission',approvals.at(-1));
    }
  }

 const processed=(id:string)=>!!db.prepare('SELECT 1 FROM d22_processed WHERE turn_id=?').get(id);
 const mark=(id:string,kind:string)=>db.prepare('INSERT OR IGNORE INTO d22_processed VALUES(?,?)').run(id,kind);
 const submission=(tr:any,name:string)=>db.prepare('SELECT * FROM d22_tool_receipts WHERE turn_id=? AND name=?').get(tr.turn_id,name) as any;
 const latestAttempt=(id:string)=>db.prepare('SELECT a.*,d.delegation_id,d.delivery_state,d.target_json FROM agent_delegation_attempts a JOIN agent_delegations d ON d.delegation_id=a.delegation_id WHERE d.child_task_id=? ORDER BY a.ordinal DESC LIMIT 1').get(id) as any;
 async function createReview(t:any){
  if(db.prepare("SELECT 1 FROM d22_review_jobs WHERE ticket=? AND sha=? AND state!='finished'").get(t.ticket,t.sha))return;
  const member=ledger.member(t.reviewer),path=git.workspace(t.taskId)!.path;
  const tests=reviewTest({sha:t.sha},t);save('review-test-'+t.ticket+'-'+t.sha+'.json',tests);
  const id=create(member,'D22 independent review '+t.ticket,path);
  const text='你是冻结配置指定的独立复核者。只能读取被审 worktree，不修改文件。当前精确 Git SHA='+t.sha+'；合同='+JSON.stringify(t.contract)+'；宿主已经在精确 Git 只读快照运行测试并提供真实结果：'+JSON.stringify(tests)+'。检查当前真实代码和 Git 差异。scopeDecision.deferred 表示该精确候选暂缺由另一计划票负责且非当前前置依赖的文件，相关集成级 AC 明确延至最终完整 oracle，未判通过也不是当前票的环境故障；按当前授权实现、实际作者测试与适用检查独立判断，若局部证据不足仍可 BLOCKED，真实缺陷仍 FAIL。根据证据用 wy_submit_review 提交当前 SHA，PASS/FAIL/BLOCKED；FAIL 必须引用 AC 或具体可复验证据；测试环境受阻是 BLOCKED 而非业务FAIL。最终文本不作为复核回执。';
  ledger.enqueue(member.profileId,id,'review',t.ticket);
  // register before kick so call authentication can resolve the review.
  const key='d22-review-'+sha(t.ticket+t.sha+id).slice(0,32),rec=store.acceptTurn({taskId:id,clientInputId:key,text,sourceKind:'system'});
  db.prepare('INSERT INTO d22_review_jobs VALUES(?,?,?,?,?,?)').run(id,t.ticket,t.sha,rec.turn.turn_id,'queued',JSON.stringify(tests));
  tasks.kick(id);record('review-created',{ticket:t.ticket,sha:t.sha,taskId:id,turnId:rec.turn.turn_id,member:member.profileId,tests: {authorStatus:tests.authorTests?.status,objective:tests.objective}});
 }
 async function rework(t:any,findings:any){
  if(!ledger.ready(t.ticket).ready||ledger.queueRow(t.taskId))return;
  const a=latestAttempt(t.taskId);if(!a||!['delivered','queued_for_parent'].includes(a.delivery_state))return;
  const id=randomUUID(),target=JSON.parse(a.target_json),text='宿主系统独立复核问题：'+JSON.stringify(findings)+'。保持原任务/会话/工作副本，修正真实缺陷、运行回归并提交新 Git SHA，再调用 wy_submit_work。';
  db.transaction(()=>{
   target.startHead=t.sha;target.resultItemId=undefined;target.mergeFailures=0;
   db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,created_at) VALUES(?,?,?,'rework',?,?)").run(id,a.delegation_id,a.ordinal+1,JSON.stringify({text,sourceKind:'system'}),iso());
   db.prepare("UPDATE agent_delegations SET delivery_state='queued',target_json=?,updated_at=? WHERE delegation_id=?").run(JSON.stringify(target),iso(),a.delegation_id);
   const rec=store.acceptTurn({taskId:t.taskId,clientInputId:'delegate-'+id,text,sourceKind:'system'});
   db.prepare('UPDATE agent_delegation_attempts SET child_turn_id=? WHERE attempt_id=?').run(rec.turn.turn_id,id);
   ledger.enqueue(t.memberId,t.taskId,'rework',t.ticket);
  })();co.userContinued(t.taskId);record('rework',{ticket:t.ticket,taskId:t.taskId,prior:t.sha,findings});
 }
 async function integrate(t:any){
  const range=actualRange(t,t.sha),before=gitHead();
  for(const c of range.commits){const exists=spawnSync(gitBin,['merge-base','--is-ancestor',c,'HEAD'],{cwd:work,env:env0});if(exists.status!==0&&!shell(work,['log','--format=%B']).includes('(cherry picked from commit '+c+')'))shell(work,['cherry-pick','-x',c]);}
  const check=await git.checkMerge(work,range,'d22-integration');if(!check.pass)throw Error('integration check '+JSON.stringify(check));
  ledger.markIntegrated(t.ticket,t.sha,gitHead());integrations.push({ticket:t.ticket,currentCommit:t.sha,before,integrationSha:gitHead(),range,check});save('integrations.json',integrations);record('integrated',{ticket:t.ticket,sha:t.sha,integration:gitHead()});
 }
 function runOracle(){
  const ac=config.planRules.requiredAC,commit=gitHead();
  const exact=runReviewSnapshot({root,authorPath:work,sha:commit,selectedAC:ac,oracleDir,reviewTestCommands:config.reviewTestCommands});
  const o=exact.objective,total=o?.cases??ac.length,passed=o?.passed??0,pass=total===ac.length&&passed/total>=0.9&&exact.worktreeUnchanged;
  const result={pass,complete:passed===total,passed,total,failed:o?.results?.filter((x:any)=>x.status!=='PASS'),integrationSha:commit,status:o?.status,details:o,exact};
  ledger.recordOracle(commit,result);h.set('oracle',result);save('oracle-result.json',result);record('oracle',{passed,total,pass});return result;
 }
 async function crashRecover(){
  const r=priorRecovery;if(!r)throw Error('missing recovered prior state');
  const first=m14Snapshot(),nativeStarts=h.snapshot().native.filter((x:any)=>x.native_id).length;
  await delay(1250);const second=m14Snapshot();
  if(JSON.stringify(first)!==JSON.stringify(second)||h.snapshot().native.filter((x:any)=>x.native_id).length!==nativeStarts||nativeStarts!==r.seam.starts)throw Error('unexpected pre-continue mutation or dispatch');
  save('recovery-before-continue.json',{oldHostStopped:true,observationMs:1250,originalStarts:r.seam.starts,startsNow:nativeStarts,after:h.snapshot(),ledger:ledger.snapshot(),m14:second,unknown:r.unknown,physicalDrains:r.drains});
  ledger.continue('simulated user continue');h.operation('continue','simulated user continue');record('operator-continue',{simulated:true,originalStarts:nativeStarts});
  for(const tr of r.unknown){
   const task=store.task(tr.task_id)!,q=ledger.queueRow(task.id),t=ticketFor(task.id);
   if(!q||!t||t.state!=='running'||q.state!=='unknown'||tr.status!=='unknown')throw Error('old author unknown state drift');
   const proof=r.drains.find((x:any)=>x.runId===tr.run_id);if(!proof?.drained)throw Error('old exact physical drain not proved');
   ledger.release(task.id,{...proof,drained:true,processStopped:true,reason:'exact prior group drained'});
   const a=latestAttempt(task.id),target=JSON.parse(a.target_json),nextId=randomUUID(),newKey='delegate-'+nextId,text='宿主恢复事件：此前原输入结果未知，勿重发；在原工作副本核对已存在代码/提交，完成当前冻结合同，测试并调用提交工具。';
   db.transaction(()=>{
    ledger.resumeInterrupted(t.ticket,{operatorConfirmed:true,newInputKey:newKey,oldInputKey:tr.client_input_id,oldTurnId:tr.turn_id,operatorEventId:'d22-continue-'+tr.turn_id});
    target.startHead=t.sha??target.startHead;target.resultItemId=undefined;target.mergeFailures=0;
    db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,created_at) VALUES(?,?,?,'rework',?,?)").run(nextId,a.delegation_id,a.ordinal+1,JSON.stringify({text,sourceKind:'system'}),iso());
    db.prepare("UPDATE agent_delegations SET delivery_state='queued',target_json=?,updated_at=? WHERE delegation_id=?").run(JSON.stringify(target),iso(),a.delegation_id);
    const rec=store.acceptTurn({taskId:task.id,clientInputId:newKey,text,sourceKind:'system'});
    db.prepare('UPDATE agent_delegation_attempts SET child_turn_id=? WHERE attempt_id=?').run(rec.turn.turn_id,nextId);
    record('new-system-continuation',{taskId:task.id,originalTurn:tr.turn_id,originalKey:tr.client_input_id,newTurn:rec.turn.turn_id,newKey,delegationId:a.delegation_id,worktree:git.workspace(task.id)?.path});
   })();
  }
  h.set('recovered',true);
  const wakes=[];
  for(const original of r.accepted){
   const t=store.turn(original.turn_id);if(!t||t.status!=='accepted'||t.input_ref!==original.input_ref||t.client_input_id!==original.client_input_id)throw Error('old accepted input drift');
   if(!['delegation','notification','system'].includes(t.source_kind))throw Error('unexpected accepted source');
   const receipt=originalEnqueue(t.task_id,t.client_input_id,JSON.parse(t.input_ref).text,t.source_kind as any,true);
   if(!receipt.duplicate||receipt.turn.turn_id!==t.turn_id||receipt.turn.input_ref!==t.input_ref)throw Error('original wake did not reuse exact receipt');
   wakes.push({taskId:t.task_id,turnId:t.turn_id,key:t.client_input_id,sourceKind:t.source_kind,inputSha:sha(t.input_ref),duplicate:true});
  }
  for(const t of db.prepare("SELECT task_id FROM agent_tasks").all() as any[])co.userContinued(t.task_id);
  save('recovery-after-continue.json',{snapshot:h.snapshot(),ledger:ledger.snapshot(),m14:m14Snapshot(),wakes,unknownOriginalStillUnknown:r.unknown.every((t:any)=>store.turn(t.turn_id)?.status==='unknown'),originalUnknownKeyNeverResent:true});
 }
 let success=false,error:string|null=null,startedAt=Date.now(),firstTurn:string|null=h.get('firstTurn'),lastProgress=Date.now(),lastEventLen=events.length;
 try{
  if(init){
   save('setup.json',{scenario,config,baseline,specDigest,versions,birth,hostId,rolePrompt:prompt,cap});
   h.operation('start','simulated confirmed requirements');ledger.continue('initial confirmed requirements');
   const text=scenario.mode==='smoke'?'这是受控真实父会话冒烟夹具。宿主将以当前真实 active Run 身份提交冻结单票计划并委派。请只读查看当前 spec.md，简短说明实验项目目标，不自行派发或写文件。':prompt;
   const result=await tasks.submit(parentId,{clientInputId:'d22-lead-initial',text,expectedSelectionRevision:tasks.snapshot(parentId).selectionRevision});
   firstTurn=result.turnId;h.set('firstTurn',firstTurn);inputRows.push({at:iso(),key:'d22-lead-initial',source:'user',text});save('lead-inputs.json',inputRows);
  }else await crashRecover();
  while(!fatal&&Date.now()-startedAt<1800000){
   await respondApprovals();
   if(events.length!==lastEventLen){lastEventLen=events.length;lastProgress=Date.now();}
   for(const a of active.values())if(Date.now()-a.started>600000)fatal='single native turn deadline';
   if(scenario.mode==='plan'){
    if(firstTurn&&terminal.has(store.turn(firstTurn)?.status??'')&&active.size===0){
     const p=ledger.currentPlan();if(p){success=true;break;}
     const attempts=store.turns(parentId).filter((t:any)=>t.native_turn_id);
     if(attempts.length>=cap){fatal='plan not accepted within cap';break;}
     if(!store.queuedTurns(parentId).length)tasks.enqueueHost(parentId,'d22-plan-retry-'+attempts.length,'宿主事件：尚未有接受计划。按工具实际拒绝规则修正（不代为拆分），调用 wy_plan。','system',true);
    }
    await delay(100);continue;
   }
   for(const t0 of ledger.listTickets()){
    const t=ledger.readTicket(t0.ticket),a=latestAttempt(t.taskId);if(!a?.child_turn_id||processed(a.child_turn_id))continue;
    const tr=store.turn(a.child_turn_id);if(!tr||!terminal.has(tr.status))continue;
    if(tr.status!=='completed'){if(tr.status==='unknown'&&h.get('recovered'))continue;fatal='author non-success '+t.ticket+' '+tr.status;break;}
    if(!['delivered','queued_for_parent'].includes(a.delivery_state)||!a.commit_range)continue;
    const submit=submission(tr,'wy_submit_work');
    if(!submit){
     await drain(t.taskId,tr.run_id!);mark(tr.turn_id,'missing-tool');
     // No final text parsing. A new system prompt asks for the missing explicit receipt.
     const id=randomUUID(),text='宿主未收到 wy_submit_work 结构化回执。请核对已有当前 HEAD 和真实自测，调用工具提交；不为凑版本修改代码。';
     db.transaction(()=>{db.prepare("UPDATE d21_tickets SET state='rework' WHERE ticket=? AND state='running'").run(t.ticket);ledger.event('missing-submit-system-continuation',{ticket:t.ticket,oldTurn:tr.turn_id});db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,created_at) VALUES(?,?,?,'rework',?,?)").run(id,a.delegation_id,a.ordinal+1,JSON.stringify({text,sourceKind:'system'}),iso());db.prepare("UPDATE agent_delegations SET delivery_state='queued' WHERE delegation_id=?").run(a.delegation_id);const rr=store.acceptTurn({taskId:t.taskId,clientInputId:'delegate-'+id,text,sourceKind:'system'});db.prepare('UPDATE agent_delegation_attempts SET child_turn_id=? WHERE attempt_id=?').run(rr.turn.turn_id,id);ledger.enqueue(t.memberId,t.taskId,'rework',t.ticket);})();co.userContinued(t.taskId);continue;
    }
    await drain(t.taskId,tr.run_id!);mark(tr.turn_id,'author-submitted');const current=ledger.readTicket(t.ticket);if(current.state==='review_pending')await createReview(current);
   }
   for(const j of db.prepare("SELECT * FROM d22_review_jobs WHERE state='queued'").all() as any[]){
    const tr=store.turn(j.turn_id);if(!tr||!terminal.has(tr.status))continue;
    if(tr.status!=='completed'){if(tr.status==='unknown'&&h.get('recovered'))continue;fatal='review non-success '+j.ticket+' '+tr.status;break;}
    const rec=submission(tr,'wy_submit_review');await drain(j.task_id,tr.run_id!);
    if(!rec){
     const id=tasks.enqueueHost(j.task_id,'d22-review-submit-'+tr.turn_id,'宿主未收到 wy_submit_review；请核对当前证据并调用工具提交，最终文本不作判定。','system',false).turn.turn_id;
     ledger.enqueue(memberFor(j.task_id).profileId,j.task_id,'review',j.ticket);db.prepare('UPDATE d22_review_jobs SET turn_id=? WHERE task_id=?').run(id,j.task_id);tasks.kick(j.task_id);continue;
    }
    db.prepare("UPDATE d22_review_jobs SET state='finished' WHERE task_id=?").run(j.task_id);mark(tr.turn_id,'review-submitted');
    const t=ledger.readTicket(j.ticket);
    if(t.state==='passed'){await integrate(t);}
    else if(t.state==='rework'){const issues=(db.prepare('SELECT issues_json FROM d22_review_submissions WHERE receipt_id=?').get(tr.turn_id) as any);await rework(t,JSON.parse(issues.issues_json));}
    else if(t.state==='review_blocked'){record('review-blocked',{ticket:t.ticket,sha:t.sha});notify('d22-blocked-'+t.sha,'review-blocked',{ticket:t.ticket,sha:t.sha});}
    else if(t.state==='fault'){notify('d22-fault-'+t.sha,'fault',{ticket:t.ticket,failCount:t.failCount});}
   }
   for(const j of db.prepare("SELECT task_id FROM d22_review_jobs WHERE state='queued'").all() as any[])tasks.kick(j.task_id);
   for(const t of ledger.listTickets()){
    if(t.state==='review_pending'&&!ledger.queueRow(t.taskId))await createReview(t);
    if(t.state==='passed'&&!ledger.queueRow(t.taskId)&&!db.prepare("SELECT 1 FROM d22_review_jobs WHERE ticket=? AND state='queued'").get(t.ticket))await integrate(t);
   }
   const p=ledger.currentPlan(),all=ledger.listTickets();
   queuePeak=Math.max(queuePeak,ledger.snapshot().queue.filter((q:any)=>q.state==='queued').length);
   if(scenario.kill&&!h.get('crashSeam')){
    const aTicket=ledger.readTicket(fixtureA),bTicket=ledger.readTicket(fixtureB),cTicket=ledger.readTicket(fixtureC);
    const author=[...active.values()].find(a=>a.taskId===bTicket?.taskId&&bTicket.state==='running');
    const pendingReview=db.prepare("SELECT * FROM d22_review_jobs WHERE ticket=? AND state='queued'").get(fixtureA) as any;
    const cAttempt=cTicket&&latestAttempt(cTicket.taskId),queuedAuthorTurn=cAttempt?.child_turn_id&&store.turn(cAttempt.child_turn_id);
    const visible=author&&store.items(author.taskId,{limit:50}).find((i:any)=>i.turnId===author.turnId&&['assistant_message','command_execution','file_change','file_search','tool_call'].includes(i.type));
    const receiptPending=[...active.values()].some(a=>db.prepare('SELECT 1 FROM d22_tool_receipts WHERE turn_id=?').get(a.turnId));
    if(h.get('controlledAccepted')&&author&&aTicket?.state==='review_pending'&&pendingReview&&store.turn(pendingReview.turn_id)?.status==='accepted'&&ledger.queueRow(pendingReview.task_id)?.state==='queued'&&queuedAuthorTurn?.status==='accepted'&&ledger.queueRow(cTicket.taskId)?.state==='queued'&&visible&&!receiptPending&&active.size===1&&store.turn(h.get('firstTurn'))?.status==='completed'&&!db.prepare("SELECT 1 FROM capability_runs WHERE owner_instance_id=? AND state='preparing' AND pid IS NULL").get(hostId)){
     const ownedRuns=(db.prepare("SELECT run_id,task_id,pid,process_started_at,binding_id FROM capability_runs WHERE owner_instance_id=? AND state NOT IN ('stopped','failed') AND pid IS NOT NULL").all(hostId) as any[]);
     const actualGroups=ownedRuns.map(r=>({runId:r.run_id,groupState:processes.ownedGroup({pid:r.pid,startedAt:r.process_started_at})?.state,processState:processes.state({pid:r.pid,startedAt:r.process_started_at})}));
     if(!actualGroups.some(x=>x.runId===author.runId&&x.groupState==='running'&&x.processState==='running'))throw Error('active author group not proven');
     const seam={birth,hostId,starts:h.snapshot().native.filter((r:any)=>r.native_id).length,author,aTicket,bTicket,cTicket,pendingReview,queuedAuthorTurn,visible:{type:visible.type,turnId:visible.turnId,payloadSha:sha(JSON.stringify(visible.payload??visible))},ownedRuns,actualGroups,ledger:ledger.snapshot(),m14:m14Snapshot(),host:h.snapshot()};
     h.set('crashSeam',seam);h.operation('pause','predeclared SIGKILL');ledger.pause('predeclared SIGKILL');save('crash-seam.json',seam);db.pragma('wal_checkpoint(FULL)');process.kill(process.pid,'SIGKILL');
    }
   }
   if(p&&p.tickets.every((x:any)=>all.some((t:any)=>t.ticket===x.ticket&&t.state==='integrated'))){
    let o=h.get('oracle');if(!o||o.integrationSha!==gitHead()){o=runOracle();notify('d22-oracle-'+gitHead(),'integrated-oracle',{passed:o.passed,total:o.total,failed:o.failed,integration:gitHead()});}
    if(scenario.mode==='smoke'&&o.pass&&!h.get('delivery'))await closeDelivery('controlled single-ticket integration',null);
   }
   if(scenario.mode==='full'&&p){
    // Give leader a factual aggregate only when it has not registered all planned tickets.
    const registered=new Set(all.map((x:any)=>x.ticket));const missing=p.tickets.filter((x:any)=>!registered.has(x.ticket));
    if(missing.length&&active.size===0&&!store.queuedTurns(parentId).length)notify('d22-plan-missing-'+sha(JSON.stringify([...registered])),'plan-registered-status',{missing:missing.map((x:any)=>x.ticket),status:status()});
   }
   const delivery=h.get('delivery');
   if(delivery&&active.size===0&&(!delivery.turnId||store.turn(delivery.turnId)?.status==='completed')){
    // Receipt-only child notifications have fulfilled their purpose; completed parent native
    // delivery is the authority. Preserve cancellation audit; never replay an old result.
    for(const tr of store.queuedTurns(parentId))if(tr.source_kind==='notification'&&tr.client_input_id.startsWith('result-')){
     tasks.cancelQueued(parentId,tr.turn_id);record('notification-reconciled',{turnId:tr.turn_id,key:tr.client_input_id});
    }
    if(!store.queuedTurns(parentId).length&&!ledger.snapshot().queue.some((q:any)=>['active','queued','unknown'].includes(q.state))){if(scenario.kill&&!h.get('recovered')){fatal='M12 controlled crash seam not reached';break;}success=true;break;}
   }
   if(Date.now()-lastProgress>120000&&active.size===0){fatal='bounded no-progress '+JSON.stringify(status());break;}
   if(firstTurn&&['failed','unknown','interrupted'].includes(store.turn(firstTurn)?.status??'')&&!h.get('recovered')){fatal='initial parent did not complete';break;}
   await delay(150);
  }
  if(!success)throw Error(fatal??'host deadline');
 }catch(e){error=String((e as Error).stack??e);record('failure',{error,fatal});throw e;}
 finally{
  stopping=true;stopLive();await co.close();await runs.closeAll();
  const rows=db.prepare('SELECT run_id,task_id,pid,process_started_at,state,error_code FROM capability_runs ORDER BY started_at').all() as any[],drains=[];
  for(const r of rows)if(r.pid&&r.process_started_at){const drained=await runs.drainNativeGroup(r.run_id);drains.push({runId:r.run_id,taskId:r.task_id,state:processes.state({pid:r.pid,startedAt:r.process_started_at}),drained});}
  const clean=drains.every(x=>x.state==='stopped'&&x.drained);
  save('m14-ledger.json',{tasks:db.prepare('SELECT task_id,parent_task_id,selection_json,mode FROM agent_tasks').all(),turns:db.prepare('SELECT turn_id,task_id,client_input_id,status,source_kind,run_id,native_turn_id,accepted_at,started_at,ended_at,error_code FROM agent_turns ORDER BY accepted_at').all(),runs:rows,delegations:db.prepare('SELECT * FROM agent_delegations').all(),attempts:db.prepare('SELECT * FROM agent_delegation_attempts').all(),bindings:db.prepare('SELECT binding_id,task_id,profile_id,native_id FROM agent_bindings').all(),workspaces:db.prepare('SELECT * FROM agent_workspaces').all()});
  save('lead-inputs-actual.json',db.prepare('SELECT turn_id,client_input_id,source_kind,input_ref,status FROM agent_turns WHERE task_id=? ORDER BY accepted_at,rowid').all(parentId));
  h.set('operation',success&&clean?'delivered':'paused');save('host-state.json',h.snapshot());save('candidate-ledger.json',ledger.snapshot());save('result.json',{success:success&&clean,error,fatal,scenario,actualNativeStarts:h.snapshot().native.filter((r:any)=>r.native_id).length,cap,peak,queuePeak,delivery:h.get('delivery'),oracle:h.get('oracle'),plan:ledger.currentPlan(),recovered:h.get('recovered'),drains,allDrained:clean,elapsedSeconds:(Date.now()-startedAt)/1000,baselineUnchanged:shell(repo,['rev-parse','HEAD'])===baseline,finalIntegration:gitHead(),humanInterventions:[]});
  server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));db.close();
  if(!clean)throw Error('owned native groups not drained');
 }
},1900000);
