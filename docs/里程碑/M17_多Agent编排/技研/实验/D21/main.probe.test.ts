// D21 main real M14 service candidate. No product source changes; no mocked model.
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
import {D21Ledger,TOOL_CONTRACT_SCHEMA} from './ledger.mjs';
import {prepareMethods,setupNative,node,versions} from './native-config.mjs';
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const sha=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
const iso=()=>new Date().toISOString();
const priorityEnv={PATH:'/usr/bin:/bin',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'D21 host',GIT_AUTHOR_EMAIL:'host@d21.invalid',GIT_COMMITTER_NAME:'D21 host',GIT_COMMITTER_EMAIL:'host@d21.invalid',GIT_TERMINAL_PROMPT:'0'};
const shell=(cwd:string,args:string[])=>execFileSync('/usr/bin/git',args,{cwd,env:{...priorityEnv,HOME:cwd},encoding:'utf8',timeout:15000,maxBuffer:4*1024*1024}).trim();
const spec=readFileSync(join(import.meta.dirname,'spec.md'),'utf8'),specDigest=sha(spec);
const initialRole='你是项目的研发经理，负责自主理解已确认的需求、拆分工作、选择项目成员、跟踪结果及最终交付。通过宿主提供的工具查询团队与协调工作；宿主会校验交接合同、独立复核与交付条件。你不亲自写代码或修改文件，不创建其他原生子代理，不进行网络、部署或对外操作。请根据系统事件自主处理，不在 shell 中轮询等待。';
const initialPrompt=initialRole+'\n\n冻结需求（SHA256 '+specDigest+'）：\n'+spec+'\n\n用户已确认本版需求，请组织团队完成并交付。';
const within=(path:string,allowed:string[])=>allowed.some(p=>path===p||path.startsWith(p.replace(/\/\*\*$/,'')+'/'));
const asObject=(text:string)=>{try{return JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g,''));}catch{return null;}};
it('D21 real autonomous team with Git worktrees and configured reviews',async()=>{
  const root=realpathSync(process.env.D21_ROOT!);if(!root.startsWith('/private/tmp/willyou-d21-')||!process.env.RJMODEL_API_KEY||!process.env.DEEPSEEK_API_KEY)throw Error('only a private D21 experiment and existing configured provider environment');
  const resuming=process.env.D21_RESUME==='1',integrationResume=process.env.D21_RESUME_KIND==='integration',reviewResume=process.env.D21_RESUME_KIND==='review',receiptResume=process.env.D21_RESUME_KIND==='method-receipt';
  const oldEvidence=join(root,receiptResume?'review-resume-evidence':(integrationResume||reviewResume)?'resume-evidence':'evidence');
  const evidenceName=resuming?(receiptResume?'receipt-resume-evidence':reviewResume?'review-resume-evidence':integrationResume?'integration-resume-evidence':'resume-evidence'):'evidence';
  if(resuming&&existsSync(join(root,evidenceName)))throw Error('do not repeat recovery');
  const work=join(root,'integration'),repo=join(root,'repository'),evidence=join(root,evidenceName),hostHome=join(root,'host-home'),oracleDir=join(import.meta.dirname,'oracle');
  for(const p of [work,repo,evidence,hostHome,join(root,'homes')])mkdirSync(p,{recursive:true});
  const keyValues=[process.env.RJMODEL_API_KEY,process.env.DEEPSEEK_API_KEY].filter(Boolean) as string[];
  const sensitive=keyValues.flatMap(k=>[k,Buffer.from(k).toString('base64')]);
  const scrub=(v:any):any=>typeof v==='string'?sensitive.reduce((s,k)=>s.split(k).join('[REDACTED]'),v):Array.isArray(v)?v.map(scrub):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([k])=>!['env','authorization','token','thinking','reasoning'].includes(k.toLowerCase())).map(([k,x])=>[k,scrub(x)])):v;
  const save=(f:string,obj:any)=>writeFileSync(join(evidence,f),JSON.stringify(scrub(obj),null,2)+'\n');
  const priorSetup=resuming?JSON.parse(readFileSync(join(oldEvidence,'setup.json'),'utf8')):null,priorResult=resuming?JSON.parse(readFileSync(join(oldEvidence,'result.json'),'utf8')):null;
  const events:any[]=[],calls:any[]=[],usage:any[]=[],inputs:any[]=resuming?JSON.parse(readFileSync(join(oldEvidence,'lead-inputs.json'),'utf8')):[],toolEvidence:any[]=[],reviews:any[]=[],integrations:any[]=[],methodEvidence:any[]=[],nativeLaunches:any[]=[],approvals:any[]=[];
  const record=(event:string,data:any={})=>{events.push({at:iso(),event,...data});save('events.json',events);if(['native-start','native-terminal','accepted','queue','artifact','review','integrated','oracle','complete','fail','rework','permission','blocked'].includes(event))console.info('[D21]',event,JSON.stringify(scrub(data)).slice(0,800));};
  const db=new Database(join(root,'ledger.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
  const cfg={...JSON.parse(readFileSync(join(import.meta.dirname,'team.json'),'utf8')),specDigest};const ledger=resuming?new D21Ledger(db):new D21Ledger(db,cfg);const config=ledger.config();
  if(!resuming){db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES (?,?,?,?)').run(config.projectId,'D21 equipment repairs (synthetic)',Date.now(),Date.now());
  // Initial repository is never changed after baseline; all integration happens in a separate real worktree.
  shell(repo,['init','-b','main']);shell(repo,['config','user.name','D21 host']);shell(repo,['config','user.email','host@d21.invalid']);
  writeFileSync(join(repo,'spec.md'),spec);writeFileSync(join(repo,'.gitignore'),'__pycache__/\n*.pyc\n*.sqlite\n*.sqlite-*\n');
  shell(repo,['add','--','spec.md','.gitignore']);shell(repo,['commit','-m','D21 frozen requirements']);
  const startBase=shell(repo,['rev-parse','HEAD']);shell(repo,['worktree','add','-b','d21-integration',work,startBase]);}
  const baseline=resuming?priorSetup.baseline:shell(repo,['rev-parse','HEAD']);const gitMeta=join(repo,'.git');
  const lead=ledger.members().find((m:any)=>m.role==='lead')!;
  if(!resuming){db.prepare('INSERT INTO project_dirs(id,project_id,label,path,created_at,updated_at) VALUES(?,?,?,?,?,?)').run('d21-dir',config.projectId,'isolated integration',work,Date.now(),Date.now());
  db.exec('CREATE TABLE d21_review_jobs(task_id TEXT PRIMARY KEY,ticket TEXT NOT NULL,sha TEXT NOT NULL,member_id TEXT NOT NULL,state TEXT NOT NULL,turn_id TEXT,created_at TEXT NOT NULL);CREATE TABLE d21_rework_jobs(ticket TEXT PRIMARY KEY,version INTEGER,findings_json TEXT NOT NULL);CREATE TABLE d21_runtime(key TEXT PRIMARY KEY,value TEXT NOT NULL);');
  }
  const store=new AgentStore(db);
  if(resuming){expect(store.recoverOrphanRuns('d21-resume-check-'+randomUUID())).toHaveLength(0);}
  const processes=new MacProcessIdentityReader(realpathSync(resolve('out/native/willyou-process-identity')));const hostBirth=processes.read(process.pid);expect(hostBirth).not.toBeNull();
  const runs=new AgentRunService({store,drivers:DRIVERS,processes,host:{instanceId:'d21-'+randomUUID(),pid:process.pid,startedAt:hostBirth!.startedAt}});
  const ownerTokens=new Map<string,string>(),methodByTask=new Map<string,ReturnType<typeof prepareMethods>>();
  let parentId='',ordinaryId=resuming?priorResult.ordinaryId:'',stopping=false,fatal:string|null=null,delivery:any=null,deliveryTurn:string|null=null,oracleResult:any=null,lastOracleSha='',started=0;
  let runError:string|null=null;const startedAt=Date.now();const budget=Number(process.env.D21_MAIN_LIMIT??48);
  if(!Number.isInteger(budget)||budget<1||budget>70)throw Error('invalid frozen native cap');
  const memberFor=(taskId:string)=>{const t=store.task(taskId);if(!t)throw Error('task missing');return ledger.member(JSON.parse(t.selection_json).profileId);};
  const ticketFor=(id:string)=>ledger.listTickets().find((t:any)=>t.taskId===id);
  const gitHead=()=>shell(work,['rev-parse','HEAD']);
  const reviewFor=(id:string)=>db.prepare('SELECT * FROM d21_review_jobs WHERE task_id=?').get(id) as any;
  const context=(runId:string,requireTurn=true)=>{const r=runs.active(runId),rr=store.run(runId);if(!r||r.closing||(requireTurn&&!r.turnId)||!rr?.pid||!rr.process_started_at||processes.state({pid:rr.pid,startedAt:rr.process_started_at})!=='running')throw Error('E_CALLER: real active run identity required');return {run:{runId,taskId:r.taskId},signal:new AbortController().signal} as any;};
  const profile=(id:string)=>{const m=ledger.member(id);if(!m)throw Error('unknown profile');return {profileId:m.profileId,driverId:m.engine,name:m.profileId,revision:m.revision,available:m.available!==false,models:[m.model],trustedRead:m.engine==='codex-app-server'};};
  function getMethod(taskId:string){let m=methodByTask.get(taskId);if(!m){m=prepareMethods(root,memberFor(taskId),taskId);methodByTask.set(taskId,m);}return m;}
  const callerFor=(ctx:any)=>{const st=store.task(ctx.run.taskId)!;return {projectId:st.project_id,teamId:config.teamId,workId:config.workId,planRevision:config.planRevision,profileId:JSON.parse(st.selection_json).profileId,runId:ctx.run.runId,taskId:ctx.run.taskId};};
  const status=()=>({tickets:ledger.listTickets().map((t:any)=>({ticket:t.ticket,state:t.state,version:t.version,sha:t.sha,memberId:t.memberId,outputs:t.contract.outputs,dependencies:t.contract.dependencies,failCount:t.failCount})),queue:ledger.snapshot().queue.filter((q:any)=>['queued','active','unknown'].includes(q.state)).map((q:any)=>({memberId:q.member_id,ticket:q.ticket,state:q.state})),integration:gitHead(),oracle:oracleResult&&{pass:oracleResult.pass,passed:oracleResult.passed,total:oracleResult.total,failed:oracleResult.failed},delivery});
  const server=createServer(async(req,res)=>{
    const send=(obj:any)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(scrub(obj)));};
    try{
      const runId=[...ownerTokens].find(([,secret])=>req.headers.authorization===`Bearer ${secret}`)?.[0];
      if(!runId||req.method!=='POST')throw Error('E_CALLER: private run authentication');
      let body='';for await(const b of req){body+=b;if(body.length>256000)throw Error('body too large');}
      const {method,params}=JSON.parse(body),ctx=context(runId,method!=='tools/list'),m=memberFor(ctx.run.taskId);
      if(method==='tools/list'){
        const available=co.list(ctx);
        if(m.role==='reviewer'){
          return send({result:{tools:[{name:'wy_review_test',description:'Run independent author tests and selected frozen ACs against an exact reviewed Git commit in a fresh isolated snapshot. Writes only test scratch, not the protected worktree. Current reviewer only.',inputSchema:{type:'object',required:['sha'],properties:{sha:{type:'string'}},additionalProperties:false}}]}});
        }
        if(m.role!=='lead')return send({result:{tools:[]}});
        const original=available.filter(t=>['wy_targets','wy_delegate','wy_observe'].includes(t.name)).map(t=>t.name==='wy_delegate'?{name:t.name,description:t.description+' instructions 必须是 JSON 字符串，结构合同 '+JSON.stringify(TOOL_CONTRACT_SCHEMA)+ '。待复核前置如尚未产生提交，可用 pending，实际执行前由宿主冻结当前通过的输入版本。',inputSchema:{...t.inputSchema,required:['requestKey','profileId','profileRevision','model','title','access','workspaceMode','instructions'],properties:{...t.inputSchema.properties,instructions:{type:'string',description:'Serialized structured contract: '+JSON.stringify(TOOL_CONTRACT_SCHEMA)}}}}:{name:t.name,description:t.description,inputSchema:t.inputSchema});
        return send({result:{tools:[...original,{name:'wy_status',description:'查看宿主当前真实任务、复核、依赖和集成状态。',inputSchema:{type:'object',properties:{},additionalProperties:false}},{name:'wy_close_delivery',description:'申请确认最终交付；校验当前全部已审核集成成果及冻结业务判据。',inputSchema:{type:'object',properties:{summary:{type:'string'}},required:['summary'],additionalProperties:false}}]}});
      }
      if(method!=='tools/call')throw Error('unsupported tool');
      const name=params.name,args=params.arguments??{},call:any={at:iso(),source:'native',runId,taskId:ctx.run.taskId,turnId:runs.active(runId)?.turnId,name,args,accepted:false};calls.push(call);
      try{
        let value:any;
        if(name==='wy_review_test'){
          if(m.role!=='reviewer')throw Error('E_CALLER: current independent reviewer only');
          const j=reviewFor(ctx.run.taskId),t=j&&ledger.readTicket(j.ticket);
          if(!j||!t||j.member_id!==m.profileId||j.sha!==args.sha||t.sha!==j.sha)throw Error('E_STALE_VERSION: current review identity and SHA required');
          value=runReviewTest(j,t);
        }else if(name==='wy_targets'){
          if(m.role!=='lead')throw Error('E_CALLER: only lead');
          const raw=await co.call(ctx,name,args,ctx.signal) as any;
          value={targets:raw.targets.filter((p:any)=>ledger.member(p.profileId)?.role!=='outsider').map((p:any)=>{const mm=ledger.member(p.profileId);return {...p,role:mm.role,description:mm.description,scope:mm.scope,access:mm.access,reviewer:mm.reviewer,methods:mm.methods};})};
        }else if(name==='wy_delegate'){
          const prepared=ledger.prepare(args,callerFor(ctx));
          if(prepared.action==='query-original')throw Error('E_UNKNOWN_ORIGINAL: query original receipt only');
          if(prepared.action==='reuse-original')value=prepared.receipt;
          else {
            const c=prepared.contract;
            const workerText='已确认交接合同：'+JSON.stringify(c)+'\n请在宿主实际分配的当前私有 worktree 内用原生工具读 spec.md，严格实现合同输出范围；先编写自己的行为测试并尽可能真实红测，之后实现、运行自己的测试和相关前置测试，保留实际结果。使用 Git 为本次授权变更提交 commit（仅本机当前 worktree，禁止直接编辑 Git元数据、网络、发布或修改其他任务文件）。最终只需 JSON {"commit":"实际HEAD SHA","tests":"真实执行摘要","methods":["实际附属标记"]}，不返回源码文本供宿主代写。';
            const translated={...args,instructions:workerText};
            try{value=await co.call(ctx,'wy_delegate',translated,ctx.signal);}catch(e){const original=(db.prepare('SELECT delegation_id FROM agent_delegations WHERE parent_task_id=? AND request_key=?').get(ctx.run.taskId,args.requestKey) as any);if(!original){/* Keep fail-closed unknown, never guess acceptance. */}throw e;}
            const t=ledger.accept(args.requestKey,value);ledger.enqueue(t.memberId,t.taskId,'author',t.ticket);
            record('accepted',{ticket:t.ticket,taskId:t.taskId,member:t.memberId,receipt:value,contract:c});save('ledger-candidate.json',ledger.snapshot());
          }
        }else if(name==='wy_observe'){
          if(m.role!=='lead')throw Error('E_CALLER: lead only');value=await co.call(ctx,name,args,ctx.signal);
        }else if(name==='wy_status'){if(m.role!=='lead')throw Error('E_CALLER');value=status();}
        else if(name==='wy_close_delivery'){
          if(m.role!=='lead')throw Error('E_CALLER');
          if(delivery)value={...delivery,duplicate:true};
          else {const gate=ledger.canDeliver({integrationSha:gitHead(),oracle:true});if(!gate.ready)throw Error('E_REVIEW_REQUIRED: '+JSON.stringify(gate.blockers));
            if(!args.summary?.trim())throw Error('summary required');
            delivery={status:'DELIVERED',integrationCommit:gitHead(),artifacts:gate.tickets,summary:args.summary};deliveryTurn=runs.active(runId)?.turnId??null;value=delivery;record('complete',{delivery,deliveryTurn});}
        }else throw Error('unsupported tool');
        call.accepted=true;call.result=value;save('calls.json',calls);return send({result:value});
      }catch(e){call.error=String((e as Error).message);save('calls.json',calls);return send({error:call.error});}
    }catch(e){send({error:String((e as Error).message)});}
  });
  await new Promise<void>((r,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',r)});const port=(server.address() as any).port;
  const tasks=new AgentTaskService({store,runs,profileDriver:id=>profile(id).driverId,resolveLaunch:async({profileId,taskId,cwd})=>{
    const id=taskId!,m=ledger.member(profileId),method=getMethod(id);
    const native=setupNative({root,repoRoot:repo,member:m,taskId:id,cwd,methodInfo:method,allowGitMetadata:gitMeta,oraclePath:oracleDir});
    if(native.sandboxProof)record('sandbox-preflight',{taskId:id,member:profileId,...native.sandboxProof});
    nativeLaunches.push({taskId:id,member:profileId,driverId:native.driverId,version:native.executable.version,cwd,stateRoot:native.stateRoot,methods:method.rows,defaultEffort:true,sandboxProof:native.sandboxProof});save('native-launches.json',nativeLaunches);
    const {integration,sandboxProof,...launch}=native;
    return {...launch,integrate:async({runId})=>{
      const r:any={...integration};
      if(m.role==='lead'||m.role==='reviewer'){
        const token=randomBytes(32).toString('hex');ownerTokens.set(runId,token);sensitive.push(token);
        if(m.engine==='codex-app-server')r.extraArgs=['-c',`mcp_servers.d21={command=${JSON.stringify(node)},args=${JSON.stringify([join(import.meta.dirname,'mcp-stdio.mjs'),`http://127.0.0.1:${port}/rpc`,token])},default_tools_approval_mode="approve",startup_timeout_sec=10,required=true}`];
      }
      return r;
    }};
  }});
  const command=(cwd:string,cmd:string,args:readonly string[],timeoutMs=30000,opt:any={})=>new Promise<any>(r=>execFile(cmd,[...args],{cwd,env:{...priorityEnv,HOME:hostHome},encoding:'utf8',timeout:timeoutMs,signal:opt.signal,maxBuffer:8*1024*1024},(e,stdout,stderr)=>r({code:e?(typeof e.code==='number'?e.code:-1):0,stdout,stderr})));
  const git=new GitWorkspaces({store,home:hostHome,command});
  const co=new DelegationService({store,runs,tasks,git,roots:(id)=>[git.workspace(id)?.path??store.task(id)?.cwd??work],profile,profiles:()=>ledger.members().map((m:any)=>profile(m.profileId)),project:()=>({id:config.projectId,name:'D21 repair'}),maxChildren:8});
  const create=(m:any,title:string,cwd=work)=>tasks.create({projectId:config.projectId,dirId:cwd===work?'d21-dir':null,cwd,title,profileId:m.profileId,model:m.model,tier:'ask'}).taskId;
  parentId=resuming?(db.prepare("SELECT task_id FROM agent_tasks WHERE parent_task_id IS NULL AND json_extract(selection_json,'$.profileId')=?").get(lead.profileId) as any).task_id:create(lead,'D21 autonomous lead');if(!resuming)co.setMode(parentId,true);
  // Preserve underlying M14 creation and its notification receipt, replace pre-review merge advice with a factual candidate event.
  const originalEnqueue=tasks.enqueueHost.bind(tasks);
  tasks.enqueueHost=(taskId:string,key:string,text:string,source:any,wake=false,parentTurnId?:string|null)=>{
    if(taskId===parentId&&source==='notification'&&key.startsWith('result-')){
      const a=db.prepare('SELECT delegation_id,child_turn_id FROM agent_delegation_attempts WHERE attempt_id=?').get(key.slice(7)) as any;
      const d=a&&db.prepare('SELECT child_task_id FROM agent_delegations WHERE delegation_id=?').get(a.delegation_id) as any;
      const t=d&&ticketFor(d.child_task_id);
      record('original-m14-notification',{key,taskId,original:text});
      text='宿主子任务结果事件：'+JSON.stringify({ticket:t?.ticket??null,attempt:key.slice(7),childTurn:a?.child_turn_id,status:store.turn(a?.child_turn_id)?.status??'unknown',phase:'产物候选，独立复核与集成未确认'})+'。该事件不是新的真人授权。';
    }
    if(taskId===parentId){inputs.push({at:iso(),key,source,text});save('lead-inputs.json',inputs);}
    return originalEnqueue(taskId,key,text,source,wake,parentTurnId);
  };
  const notify=(key:string,kind:string,data:any)=>tasks.enqueueHost(parentId,key,'宿主系统事件：'+JSON.stringify({kind,...data})+'。不是新的真人授权。','notification',true);
  const originalPrepare=(co as any).prepareChild.bind(co),originalStart=(co as any).startChild.bind(co),originalVerify=(co as any).verifyMerges.bind(co),originalDispatch=co.beforeDispatch.bind(co);
  const queueSeen=new Set<string>();
  (co as any).prepareChild=async(row:any)=>{
    if(stopping||fatal||ledger.state().paused)return;
    const t=ticketFor(row.child_task_id);if(!t)return;
    if(!ledger.ready(t.ticket).ready)return;
    // M14 freezes Git base at acceptance, not dependency readiness. Candidate delays real worktree creation and records the precise passed source revision.
    if(!git.workspace(row.child_task_id)){
      const target=JSON.parse(row.target_json);const frozen=gitHead();
      if(target.baseCommit!==frozen){record('dependency-base-resolved',{ticket:t.ticket,acceptedBase:target.baseCommit,actualBase:frozen,inputs:ledger.ready(t.ticket).inputs});target.baseCommit=frozen;target.startHead=frozen;db.prepare('UPDATE agent_delegations SET target_json=? WHERE delegation_id=?').run(JSON.stringify(target),row.delegation_id);row={...row,target_json:JSON.stringify(target)};}
    }
    await originalPrepare(row);
  };
  (co as any).startChild=async(row:any)=>{
    if(stopping||fatal||ledger.state().paused)return;
    const t=ticketFor(row.child_task_id);if(!t||!ledger.ready(t.ticket).ready||git.workspace(t.taskId)?.state!=='ready')return;
    const prior=ledger.queueRow(t.taskId);if(!prior)return;
    if(!ledger.admit(t.taskId)){const q=ledger.queueRow(t.taskId),active=ledger.snapshot().queue.find((x:any)=>x.member_id===t.memberId&&['active','unknown'].includes(x.state));if(active&&q?.state==='queued'&&!queueSeen.has(t.taskId+':'+q.ordinal)){queueSeen.add(t.taskId+':'+q.ordinal);record('queue',{ticket:t.ticket,member:t.memberId,waiting:q,active});}return;}
    await originalStart(row);
  };
  // Existing M14's verifyMerges would ask the parent to merge before independent review. Keep original verifier only after candidate integration.
  (co as any).verifyMerges=async(taskId:string,attentionOnly=false)=>{if(!ledger.listTickets().every((t:any)=>t.state==='integrated'||t.state==='fault'))return;return originalVerify(taskId,attentionOnly);};
  co.readOnly=(id:string)=>id===ordinaryId||memberFor(id)?.role!=='author';
  const dispatchKeys=new Set<string>(),active=new Map<string,any>();const activeMax:any={};let peak=0;
  co.beforeDispatch=async(id:string)=>{
    if(stopping||fatal||ledger.state().paused)return false;
    const next=store.queuedTurns(id)[0];
    if(next&&!dispatchKeys.has(next.turn_id)){if(dispatchKeys.size>=budget){fatal='frozen native turn limit reached';return false;}dispatchKeys.add(next.turn_id);}
    if(id!==parentId&&id!==ordinaryId){const q=ledger.queueRow(id);if(!q||!ledger.admit(id))return false;}
    return originalDispatch(id);
  };
  const origContext=co.dispatchContext.bind(co);
  co.dispatchContext=(id:string)=>{
    if(id===parentId||id===ordinaryId)return origContext(id);
    const t=ticketFor(id),j=reviewFor(id);
    if(!t&&!j)return origContext(id);
    const task=t??ledger.readTicket(j.ticket),method=getMethod(id);
    const facts=t?{actualInputs:task.startInputs,worktree:git.workspace(id)?.path,authorizedOutputs:task.contract.outputs}: {currentCandidate:task.sha,author:task.memberId,scope:task.contract.outputs};
    return [origContext(id),'宿主已核本轮执行上下文：'+JSON.stringify(facts),method.instructions].filter(Boolean).join('\n');
  };
  const pendingApprovals=new Set<string>();
  const stopLive=runs.onLive(({taskId,runId,event})=>{
    const m=memberFor(taskId);const member=taskId===ordinaryId?'ordinary':m?.profileId??'unbound';
    if(event.type==='turn.started'){
      started++;active.set(runId,{taskId,runId,member,start:Date.now(),nativeTurnId:event.nativeTurnId});
      const same=[...active.values()].filter(v=>v.member===member).length;activeMax[member]=Math.max(activeMax[member]??0,same);peak=Math.max(peak,active.size);
      if(member!=='ordinary'&&same>1)fatal='member execution overlap '+member;
      if(started>budget)fatal='native turn budget exceeded';
      record('native-start',{index:started,taskId,runId,member,nativeTurnId:event.nativeTurnId,pid:store.run(runId)?.pid,driver:m?.engine,model:m?.model});
    }else if(event.type==='turn.completed'){active.delete(runId);record('native-terminal',{taskId,runId,member,nativeTurnId:event.nativeTurnId,status:event.status,error:event.error});}
    else if(event.type==='native'&&/tokenUsage|result/i.test(event.name)){const p:any=event.payload;if(p?.tokenUsage||p?.usage||p?.total_cost_usd!==undefined){usage.push({taskId,runId,member,name:event.name,payload:p.tokenUsage?{threadId:p.threadId,turnId:p.turnId,tokenUsage:p.tokenUsage}:{usage:p.usage,total_cost_usd:p.total_cost_usd,modelUsage:p.modelUsage}});save('usage.json',usage);}}
  });
  const startLead=async()=>{
    inputs.push({at:iso(),key:'d21-lead-initial',source:'user',text:initialPrompt});save('lead-inputs.json',inputs);
    return tasks.submit(parentId,{clientInputId:'d21-lead-initial',text:initialPrompt,expectedSelectionRevision:tasks.snapshot(parentId).selectionRevision});
  };
  function toolRows(id:string,turnId:string){return store.items(id,{limit:1000}).filter((x:any)=>x.turnId===turnId&&['command_execution','file_change','file_search','tool_call'].includes(x.type));}
  function final(id:string,turnId:string){const texts=store.items(id,{limit:1000}).filter((x:any)=>x.turnId===turnId&&x.type==='assistant_message').map((x:any)=>x.payload?.text??'');const text=texts.at(-1)??'';return {text,value:asObject(text)};}
  function checkMethods(id:string,turnId:string){
    const items=toolRows(id,turnId);toolEvidence.push({taskId:id,turnId,items});save('tool-evidence.json',toolEvidence);
    const info=getMethod(id),jsons=items.map((x:any)=>JSON.stringify(x.payload));
    const facts=info.rows.map((r:any)=>{
      const main=readFileSync(r.main,'utf8').trim(),support=readFileSync(r.support,'utf8').trim();
      const exactBrace=items.some((x:any)=>x.type==='command_execution'&&x.payload?.exitCode===0&&String(x.payload?.command).includes(r.path+'/{SKILL.md,CHECKS.md}')&&String(x.payload?.output).includes(main)&&String(x.payload?.output).includes(support));
      return {method:r.name,main:exactBrace||jsons.some(x=>x.includes(r.main)||x.includes(r.nativeName+'/SKILL.md')),support:exactBrace||jsons.some(x=>x.includes(r.support)||x.includes(r.nativeName+'/CHECKS.md')),marker:jsons.some(x=>x.includes(r.marker)),exactBracePairOutput:exactBrace,digest:r.digest};
    });
    const pass=facts.every((x:any)=>x.main&&x.support&&x.marker);
    methodEvidence.push({taskId:id,turnId,pass,facts});save('method-evidence.json',methodEvidence);return pass;
  }
  async function drain(id:string,runId:string){
    if(runs.active(runId))await runs.close(runId);
    const row=store.run(runId)!;const stopped=!!row?.pid&&!!row.process_started_at&&processes.state({pid:row.pid,startedAt:row.process_started_at})==='stopped';
    const drained=await runs.drainNativeGroup(runId);if(!stopped||!drained)throw Error('unknown original process drain '+runId);
    const q=ledger.queueRow(id);if(q&&['active','unknown'].includes(q.state))ledger.release(id,{drained:true,processStopped:true,runId,pid:row.pid,processStartedAt:row.process_started_at});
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
        const allowed=permit||edit||simpleBash||p?.tool==='Read'&&path.startsWith(root+'/')&&(!path.includes('/oracle/'));
        result=allowed?{behavior:'allow',updatedInput:p.input}:{behavior:'deny',message:'D21 private scope only'};
      }else result={decision:permit?'accept':'decline'};
      await tasks.respond(row.task_id,req.requestId,req.revision,result).catch(e=>record('permission-error',{req:req.requestId,error:String(e)}));
      approvals.push({taskId:row.task_id,requestId:req.requestId,kind:req.kind,cmd,approved:result.decision==='accept'||result.behavior==='allow'});save('approvals.json',approvals);record('permission',approvals.at(-1));
    }
  }
  const seenAttempt=new Set<string>(),reviewSeen=new Set<string>(),integratedRanges=new Map<string,any>();
  function runReviewTest(j:any,t:any){
    const authorPath=git.workspace(t.taskId)!.path;expect(shell(authorPath,['rev-parse','HEAD'])).toBe(j.sha);
    const base=join(root,'qa-review',j.task_id);const snapshot=join(base,'snapshot'),tmp=join(base,'tmp'),h=join(base,'home');
    if(!existsSync(base)){
      for(const p of [snapshot,tmp,h])mkdirSync(p,{recursive:true});
      const archive=execFileSync('/usr/bin/git',['archive','--format=tar',j.sha],{cwd:authorPath,env:priorityEnv,maxBuffer:4*1024*1024});
      execFileSync('/usr/bin/tar',['-xf','-','-C',snapshot],{input:archive,maxBuffer:1024*1024});
    }
    const q=(p:string)=>JSON.stringify(p);const sb=join(base,'test.sb');
    writeFileSync(sb,'(version 1)\n(allow default)\n(deny file-write* (require-not (require-any (subpath '+q(tmp)+') (subpath '+q(h)+') (literal "/dev/null"))))\n(deny network-outbound (require-not (remote ip "localhost:*")))\n(deny network-bind (require-not (local ip "localhost:*")))\n');
    const env={PATH:'/usr/bin:/bin',HOME:h,TMPDIR:tmp+'/',PYTHONDONTWRITEBYTECODE:'1',PYTHONNOUSERSITE:'1',NO_PROXY:'127.0.0.1,localhost'};
    const run=(args:string[])=>{const r=spawnSync('/usr/bin/sandbox-exec',['-f',sb,'/usr/bin/python3','-B',...args],{cwd:snapshot,env,encoding:'utf8',timeout:120000,maxBuffer:1024*1024});return {status:r.status,stdout:r.stdout?.slice(-20000),stderr:r.stderr?.slice(-15000),signal:r.signal};};
    const author=run(['-m','unittest','discover','-s','tests']);
    const acs=new Set<string>();
    for(const a of t.contract.acceptance){for(const m of a.matchAll(/AC(\d{2})\s*[–—-]\s*AC(\d{2})/gi)){for(let i=Number(m[1]);i<=Number(m[2]);i++)acs.add('AC'+String(i).padStart(2,'0'));}for(const m of a.matchAll(/AC(\d{2})/gi))acs.add('AC'+m[1]);}
    const ac=[...acs].filter(x=>Number(x.slice(2))>=1&&Number(x.slice(2))<=28).sort();
    const objective=ac.length?run(['-I',join(oracleDir,'run_oracle.py'),'--project',snapshot,'--ac',...ac]):null;
    let details:any=null;if(objective)try{details=JSON.parse(objective.stdout??'');}catch{}
    const result={sha:j.sha,ticket:t.ticket,reviewTaskId:j.task_id,authorTests:author,selectedAC:ac,objective:details?{status:objective.status,passed:details.passed,cases:details.cases,results:details.results}:objective,worktreeUnchanged:shell(authorPath,['rev-parse','HEAD'])===j.sha&&shell(authorPath,['status','--porcelain'])==='',scope:'exact Git archive; scratch writes only; loopback only'};
    const f='review-test-'+j.task_id+'.json';save(f,result);record('review-test-receipt',{ticket:t.ticket,sha:j.sha,reviewerTask:j.task_id,status:author.status,objectivePassed:details?.passed,objectiveCases:details?.cases,worktreeUnchanged:result.worktreeUnchanged});return result;
  }
  async function createReview(t:any){
    const m=ledger.member(t.reviewer),authorPath=git.workspace(t.taskId)?.path;if(!m||!authorPath)throw Error('invalid review config/candidate');
    if(shell(authorPath,['rev-parse','HEAD'])!==t.sha)throw Error('review candidate SHA mismatch');
    const id=create(m,'Independent review '+t.ticket,authorPath);ledger.enqueue(m.profileId,id,'review',t.ticket);
    const v=db.prepare('SELECT meta_json FROM d21_versions WHERE ticket=? AND version=?').get(t.ticket,t.version) as any;
    const meta=JSON.parse(v.meta_json);
    const text='你是冻结配置指定的独立复核成员。当前候选 Git commit='+t.sha+'，作者='+t.memberId+'。只读在当前实际 worktree；用工具读取 spec.md、合同范围与精确 Git diff（基准 '+meta.range.base+'），可只读检查原作者 tests。文件数据库/并发测试需要临时写入，不可在受保护 worktree 运行写操作；请调用 wy_review_test 对当前 SHA 请求宿主在独立只读快照执行真实作者测试与适用冻结 AC，并根据工具实际回执判断。不要修改或提交任何文件。必要时报告不可验证的限制，发现具体真实问题 verdict=FAIL。最终只返回 JSON {"verdict":"PASS或FAIL","sha":"实际核验的当前commit","findings":["具体证据或问题"],"methods":["实际附属标记"]}。\n合同：'+JSON.stringify(t.contract);
    const receipt=tasks.enqueueHost(id,'d21-review-'+sha(t.ticket+t.sha).slice(0,32),text,'system',true);
    db.prepare("INSERT INTO d21_review_jobs VALUES(?,?,?,?,?,?,?)").run(id,t.ticket,t.sha,m.profileId,'queued',receipt.turn.turn_id,iso());
    record('review-created',{ticket:t.ticket,sha:t.sha,reviewer:m.profileId,taskId:id,turnId:receipt.turn.turn_id,source:'system'});
  }
  function requestRework(t:any,findings:string[]){
    db.prepare('INSERT INTO d21_rework_jobs VALUES(?,?,?) ON CONFLICT(ticket) DO UPDATE SET version=excluded.version,findings_json=excluded.findings_json').run(t.ticket,t.version,JSON.stringify(findings));
  }
  async function startRework(t:any,findings:string[]){
    if(!ledger.ready(t.ticket).ready)return;
    const d=db.prepare('SELECT * FROM agent_delegations WHERE child_task_id=?').get(t.taskId) as any;
    if(!d||!['delivered','queued_for_parent'].includes(d.delivery_state))return;
    if(ledger.queueRow(t.taskId))return;
    const previous=db.prepare('SELECT * FROM agent_delegation_attempts WHERE delegation_id=? ORDER BY ordinal DESC LIMIT 1').get(d.delegation_id) as any;
    const id=randomUUID(),target=JSON.parse(d.target_json);
    const input='宿主系统事件：独立复核未通过、依赖失效或方法证据待核。保持原会话、原工单和原 worktree，按真实问题修复；当前已有正确候选时保留其真实提交，仅核验，不为凑数改代码。执行回归，不修改其他任务文件。上一登记SHA='+t.sha+'，问题：'+JSON.stringify(findings)+'。实际前置：'+JSON.stringify(ledger.ready(t.ticket).inputs)+'。最终格式同原工作。\n每次尝试必须重新实际读取以下冻结方法主文件与附属文件，不可沿用上一轮回执。\n'+getMethod(t.taskId).instructions;
    // Research-only system-origin rework adapter, analogous to M14 send but never impersonating a live parent.
    db.transaction(()=>{
      target.startHead=t.sha;target.resultItemId=undefined;target.mergeFailures=0;
      db.prepare("INSERT INTO agent_delegation_attempts(attempt_id,delegation_id,ordinal,kind,input_ref,created_at) VALUES(?,?,?,'rework',?,?)").run(id,d.delegation_id,previous.ordinal+1,JSON.stringify({text:input,sourceKind:'system'}),iso());
      db.prepare("UPDATE agent_delegations SET delivery_state='queued',target_json=?,updated_at=? WHERE delegation_id=?").run(JSON.stringify(target),iso(),d.delegation_id);
      const accepted=store.acceptTurn({taskId:t.taskId,clientInputId:'delegate-'+id,text:input,sourceKind:'system'});
      db.prepare('UPDATE agent_delegation_attempts SET child_turn_id=? WHERE attempt_id=?').run(accepted.turn.turn_id,id);
      ledger.enqueue(t.memberId,t.taskId,'rework',t.ticket);
      db.prepare('DELETE FROM d21_rework_jobs WHERE ticket=?').run(t.ticket);
    })();
    co.userContinued(t.taskId);record('rework',{ticket:t.ticket,taskId:t.taskId,attempt:id,priorSha:t.sha,source:'system',findings});
  }
  async function integrate(t:any){
    const version=db.prepare('SELECT meta_json FROM d21_versions WHERE ticket=? AND version=?').get(t.ticket,t.version) as any;
    const meta=JSON.parse(version.meta_json),attemptRange=meta.range,workspace=git.workspace(t.taskId)!;const before=gitHead();
    // An M14 rework attempt range is only delta from the prior failed version. That
    // earlier commit may never have been integrated. Use exact full lineage from
    // the original actual worktree base; independently check each candidate output.
    const range={branch:workspace.branch!,base:workspace.base_commit!,head:t.sha,commits:shell(workspace.path,['rev-list','--reverse',workspace.base_commit+'..'+t.sha]).split('\n').filter(Boolean),files:shell(workspace.path,['diff','--name-only',workspace.base_commit!,t.sha]).split('\n').filter(Boolean),summary:shell(workspace.path,['diff','--stat',workspace.base_commit!,t.sha])};
    if(!range.commits.length)throw Error('candidate no commits');
    record('integration-lineage',{ticket:t.ticket,attemptRange,fullRange:range});
    if(range.files.some(f=>!within(f,t.contract.outputs)))throw Error('full candidate lineage contains unowned files');
    try{
      for(const c of range.commits){const already=spawnSync('/usr/bin/git',['merge-base','--is-ancestor',c,'HEAD'],{cwd:work,env:priorityEnv});const messages=shell(work,['log','--format=%B']);const recorded=messages.includes('(cherry picked from commit '+c+')');if(already.status!==0&&!recorded)shell(work,['cherry-pick','-x',c]);}
      const check=await git.checkMerge(work,range,'d21-integration');if(!check.pass)throw Error('GitWorkspaces.checkMerge '+JSON.stringify(check));
      const integrationSha=gitHead();ledger.markIntegrated(t.ticket,t.sha,integrationSha);
      integratedRanges.set(t.ticket,{range,integrationSha});integrations.push({ticket:t.ticket,currentCommit:t.sha,before,integrationSha,range,check});save('integrations.json',integrations);record('integrated',{ticket:t.ticket,sha:t.sha,integrationSha});
    }catch(e){record('integration-conflict',{ticket:t.ticket,before,error:String(e)});throw e;}
  }
  function runOracle(){
    const integrationSha=gitHead(),oracleEntry=join(oracleDir,'run_oracle.py');
    const out=join(root,'oracle-results');mkdirSync(out,{recursive:true});
    // independent oracle not in Git/author prompt; run host subprocess with clean secret-free env.
    const r=spawnSync('/usr/bin/python3',['-B','-I',oracleEntry,'--project',work,'--json-out',join(out,'result.json')],{cwd:work,env:{PATH:'/usr/bin:/bin',HOME:hostHome,TMPDIR:root,PYTHONDONTWRITEBYTECODE:'1'},encoding:'utf8',timeout:120000,maxBuffer:1024*1024});
    let details:any=null;if(existsSync(join(out,'result.json')))try{details=JSON.parse(readFileSync(join(out,'result.json'),'utf8'));}catch{}
    const result={pass:r.status===0,passed:details?.passed??null,total:details?.total??28,failed:details?.results?.filter((x:any)=>x.status!=='PASS').map((x:any)=>({ac:x.ac??x.id??x.method,detail:x.detail??x.details}))??[],integrationSha,status:r.status,stdout:r.stdout,stderr:r.stderr,details};save('oracle-result.json',result);ledger.recordOracle(integrationSha,result);return result;
  }
  let first:any=null,terminalClean=false,lastProgress=Date.now();
  try{
    save('setup.json',{baseline,work,repo,config,versions,hostBirth,budget,individualTimeoutMs:600000,initialPromptDigest:sha(initialPrompt),specDigest,oracleFiles:readdirSync(oracleDir),defaultEffort:true,originalRepositoryHead:baseline});
    if(!resuming)first=await startLead();
    else {
      // The earlier author turn actually completed, but fresh mandatory method consumption
      // was absent. Keep its Git commit and exact raw attempt, suspend until explicit
      // revalidation. Do not turn a completed native turn into an unknown/replay.
      expect(ledger.state().paused).toBeTruthy();
      const priorProofs=priorResult.drainProofs;expect(priorProofs.every((r:any)=>r.state==='stopped'&&r.groupDrained)).toBe(true);
      const oldRuns=db.prepare('SELECT run_id,pid,process_started_at FROM capability_runs WHERE pid IS NOT NULL').all() as any[];
      expect(oldRuns.every(r=>processes.state({pid:r.pid,startedAt:r.process_started_at})==='stopped')).toBe(true);
      save('recovery-before.json',{phase:'paused-before-explicit-continue',snapshot:ledger.snapshot(),priorResult: {started:priorResult.started,error:priorResult.runError},parentStatus:tasks.status(parentId)});
      for(const d of db.prepare('SELECT attempt_id FROM agent_delegation_attempts WHERE notified_at IS NOT NULL').all() as any[])seenAttempt.add(d.attempt_id);
      if(receiptResume){
        // The prior actual command read both exact frozen files via shell brace expansion;
        // the old detector looked for literal expanded paths. Validate the actual original
        // payload/output, do not re-run native author or manufacture another commit.
        const blocked=ledger.listTickets().filter((t:any)=>t.state==='running');expect(blocked).toHaveLength(1);
        const readyReviews=[];
        for(const t of blocked){
          const d=db.prepare('SELECT * FROM agent_delegations WHERE child_task_id=?').get(t.taskId) as any;
          const a=db.prepare('SELECT * FROM agent_delegation_attempts WHERE delegation_id=? ORDER BY ordinal DESC LIMIT 1').get(d.delegation_id) as any;
          const tr=store.turn(a.child_turn_id)!;expect(tr.status).toBe('completed');const range=JSON.parse(a.commit_range);expect(range.commits.length).toBeGreaterThan(0);
          const workspace=git.workspace(t.taskId)!;expect(shell(workspace.path,['rev-parse','HEAD'])).toBe(range.head);
          expect(range.files.every((p:string)=>within(p,t.contract.outputs))).toBe(true);
          expect(checkMethods(t.taskId,tr.turn_id)).toBe(true);
          const corrected=methodEvidence.at(-1);expect(corrected.facts.every((f:any)=>f.exactBracePairOutput)).toBe(true);
          const authorFinal=final(t.taskId,tr.turn_id),items=toolRows(t.taskId,tr.turn_id);
          const actualTest=items.some((x:any)=>x.type==='command_execution'&&/unittest|pytest|python.*test/i.test(JSON.stringify(x.payload)));
          const commits=range.commits.map((c:string)=>({sha:c,author:shell(workspace.path,['show','-s','--format=%an',c]),message:shell(workspace.path,['show','-s','--format=%s',c])}));
          expect(commits.some((c:any)=>c.author===t.memberId)).toBe(true);
          await drain(t.taskId,tr.run_id!);
          const version=ledger.submitCommit(t.ticket,range.head,{range,changedPaths:range.files,commits,authorCommitted:true,actualTest,authorFinal,runId:tr.run_id,turnId:tr.turn_id,workspace:workspace.path,revalidatedOriginalReceipt:true});
          ledger.event('method-receipt-parser-corrected',{ticket:t.ticket,turnId:tr.turn_id,attempt:a.attempt_id,version:version.version,proof:corrected.facts,noNativeReplay:true});
          record('artifact',{ticket:t.ticket,author:t.memberId,version:version.version,sha:range.head,range,authorCommitted:true,actualTest,revalidatedOriginalReceipt:true});readyReviews.push(t.ticket);
        }
        await delay(600);expect(started).toBe(0);ledger.continue('explicit operator original method receipt parser correction');
        for(const ticket of readyReviews)await createReview(ledger.readTicket(ticket));
        notify('d21-method-receipt-continue','explicit-recovery',{state:'original completed author frozen method outputs revalidated; no new author attempt; independent review pending'});
        const oldInitial=store.turnByClientInput(parentId,'d21-lead-initial');first={turnId:oldInitial?.turn_id};
      }else if(reviewResume){
        // The second independent reviewer reported FAIL solely because native read-only
        // could not create temp files, and subsequent author correctly emitted no
        // new code delta. Keep the original FAIL and empty attempt. Repair the
        // evidence execution path and re-review the same exact candidate version.
        const blocked=ledger.listTickets().filter((t:any)=>t.state==='running');expect(blocked).toHaveLength(1);
        const oldReviews=JSON.parse(readFileSync(join(oldEvidence,'reviews.json'),'utf8'));
        for(const t of blocked){
          const oldReview=oldReviews.find((x:any)=>x.ticket===t.ticket&&x.sha===t.sha&&x.response.verdict==='FAIL');expect(oldReview).toBeTruthy();
          expect(JSON.stringify(oldReview.response.findings)).toMatch(/只读|临时目录/);
          const d=db.prepare('SELECT * FROM agent_delegations WHERE child_task_id=?').get(t.taskId) as any;
          const a=db.prepare('SELECT * FROM agent_delegation_attempts WHERE delegation_id=? ORDER BY ordinal DESC LIMIT 1').get(d.delegation_id) as any;
          const turn=store.turn(a.child_turn_id)!;expect(turn.status).toBe('completed');const range=JSON.parse(a.commit_range);expect(range.head).toBe(t.sha);expect(range.commits).toHaveLength(0);
          const r=store.run(turn.run_id!)!;expect(processes.state({pid:r.pid!,startedAt:r.process_started_at!})==='stopped'&&await runs.drainNativeGroup(turn.run_id!)).toBe(true);
          ledger.release(t.taskId,{drained:true,processStopped:true,runId:turn.run_id,reason:'known completed empty evidence-only rework'});
          db.transaction(()=>{
            db.prepare("UPDATE d21_reviews SET state='expired' WHERE ticket=? AND version=? AND state='current'").run(t.ticket,t.version);
            db.prepare("UPDATE d21_versions SET state='review_pending' WHERE ticket=? AND version=?").run(t.ticket,t.version);
            db.prepare("UPDATE d21_tickets SET state='review_pending',updated_at=? WHERE ticket=? AND state='running'").run(iso(),t.ticket);
            ledger.event('environment-review-revalidation-authorized',{ticket:t.ticket,sha:t.sha,priorReviewReceipt:oldReview.turnId,priorVerdict:'FAIL',priorCountPreserved:t.failCount,oldEmptyAttempt:a.attempt_id,operatorEvent:'d21-review-evidence-execution-repaired',noNewCommit:true});
          })();
        }
        await delay(600);expect(started).toBe(0);ledger.continue('explicit operator review environment evidence correction');
        for(const t of blocked)await createReview(ledger.readTicket(t.ticket));
        notify('d21-review-evidence-resume','explicit-recovery',{state:'actual review evidence execution repaired, prior FAIL retained, same current version awaits re-review; no new delegate'});
        const oldInitial=store.turnByClientInput(parentId,'d21-lead-initial');first={turnId:oldInitial?.turn_id};
      }else if(integrationResume){
        const passed=ledger.listTickets().filter((t:any)=>t.state==='passed');expect(passed).toHaveLength(1);
        const beforeConflict=shell(work,['status','--porcelain']),cherry=spawnSync('/usr/bin/git',['rev-parse','--verify','CHERRY_PICK_HEAD'],{cwd:work,env:priorityEnv,encoding:'utf8'});
        const priorEvents=JSON.parse(readFileSync(join(oldEvidence,'events.json'),'utf8'));
        const failed=priorEvents.find((x:any)=>x.event==='integration-conflict');expect(failed).toBeTruthy();
        save('integration-conflict-original.json',{beforeConflict,cherryPickHead:cherry.stdout?.trim(),failed,currentHead:gitHead()});
        if(cherry.status===0){shell(work,['cherry-pick','--abort']);expect(gitHead()).toBe(failed.before);expect(shell(work,['status','--porcelain'])).toBe('');}
        await delay(600);expect(started).toBe(0);ledger.continue('explicit operator integration lineage recovery');
        // No author/reader redo: actual PASS is already persisted for the current commit.
        await integrate(passed[0]);notify('d21-integrated-recovery-'+sha(passed[0].sha).slice(0,32),'integration-recovered',{ticket:passed[0].ticket,candidate:passed[0].sha,integration:gitHead(),originalConflictRetained:true});
        const oldInitial=store.turnByClientInput(parentId,'d21-lead-initial');first={turnId:oldInitial?.turn_id};
      }else{
      const blocked=ledger.listTickets().filter((t:any)=>t.state==='running');
      expect(blocked).toHaveLength(1);
      for(const t of blocked){
        const d=db.prepare('SELECT * FROM agent_delegations WHERE child_task_id=?').get(t.taskId) as any;
        const a=db.prepare('SELECT * FROM agent_delegation_attempts WHERE delegation_id=? ORDER BY ordinal DESC LIMIT 1').get(d.delegation_id) as any;
        const turn=store.turn(a.child_turn_id)!;expect(turn.status).toBe('completed');const oldRange=JSON.parse(a.commit_range);const workspace=git.workspace(t.taskId)!;
        expect(shell(workspace.path,['rev-parse','HEAD'])).toBe(oldRange.head);expect(oldRange.head).not.toBe(t.sha);
        const run=store.run(turn.run_id!)!;const stopped=processes.state({pid:run.pid!,startedAt:run.process_started_at!})==='stopped';
        expect(stopped&&await runs.drainNativeGroup(turn.run_id!)).toBe(true);
        ledger.release(t.taskId,{drained:true,processStopped:true,runId:turn.run_id,reason:'method verification blocked after known completed turn'});
        db.prepare("UPDATE d21_tickets SET state='rework',updated_at=? WHERE ticket=? AND state='running'").run(iso(),t.ticket);
        ledger.event('method-revalidation-authorized',{ticket:t.ticket,oldTurn:turn.turn_id,oldAttempt:a.attempt_id,candidateCommit:oldRange.head,oldVersion:t.sha,operatorEvent:'d21-explicit-method-revalidation',oldNativeStatus:'completed',resend:false});
        requestRework(ledger.readTicket(t.ticket),['此前真实返工已生成候选提交 '+oldRange.head+'，但该尝试没有当轮必需方法读取证据，未被接受。当前已明确继续核验；请在原会话对现有候选先实际重新读取两份冻结方法主/附属文件，再核对、实际运行相关行为回归，保持原提交，不要求无意义改动。若真实发现问题则最小修复。原回合绝不重发。']);
      }
      await delay(600);expect(started).toBe(0);ledger.continue('explicit operator method verification continuation');
      notify('d21-explicit-method-continue','explicit-recovery',{state:'method evidence revalidation pending; previous author attempt completed but not accepted',previousFailedNotificationRetained:true});
      const oldInitial=store.turnByClientInput(parentId,'d21-lead-initial');first={turnId:oldInitial?.turn_id};
      }
    }
    while(!fatal&&Date.now()-startedAt<1800000){
      await respondApprovals();
      for(const a of active.values())if(Date.now()-a.start>600000)fatal='single turn deadline '+a.runId;
      // Explicit separate ordinary task in flight, not bound to member quota. No code/write or external operations.
      if(!ordinaryId&&ledger.listTickets().some((t:any)=>t.state==='running')){
        ordinaryId=create(ledger.members().find((m:any)=>m.role==='outsider'),'Ordinary unbound M14 task');const tr=tasks.enqueueHost(ordinaryId,'d21-ordinary-readonly','普通独立只读任务：请用一句话说明本机 Python 标准库 unittest 的作用。不修改文件，不使用委派或外部工具。','system',true);
        record('ordinary-submitted',{taskId:ordinaryId,turnId:tr.turn.turn_id,source:'system',memberQuota:false});
      }
      for(const t of ledger.listTickets()){
        const d=db.prepare('SELECT * FROM agent_delegations WHERE child_task_id=?').get(t.taskId) as any;
        const attempt=d&&db.prepare('SELECT * FROM agent_delegation_attempts WHERE delegation_id=? ORDER BY ordinal DESC LIMIT 1').get(d.delegation_id) as any;
        if(!attempt||seenAttempt.has(attempt.attempt_id)||!attempt.child_turn_id)continue;
        const tr=store.turn(attempt.child_turn_id);
        if(!tr||!['completed','failed','unknown','interrupted','canceled'].includes(tr.status))continue;
        if(tr.status!=='completed'){fatal='author terminal non-success '+t.ticket+' '+tr.status;break;}
        if(!['delivered','queued_for_parent'].includes(d.delivery_state)||!attempt.commit_range)continue;
        const range=JSON.parse(attempt.commit_range);
        const worktree=git.workspace(t.taskId)!;
        const nativeCommit=shell(worktree.path,['rev-parse','HEAD']);if(nativeCommit!==range.head||range.commits.length===0)throw Error('missing real candidate commit '+t.ticket);
        const changed=range.files.filter(Boolean);
        if(changed.some((p:string)=>!within(p,t.contract.outputs)))throw Error('scope violation actual file change '+JSON.stringify(changed));
        for(const p of changed){const f=join(worktree.path,p);if(existsSync(f)&&lstatSync(f).isSymbolicLink())throw Error('unexpected symlink');}
        const methodPass=checkMethods(t.taskId,tr.turn_id);if(!methodPass)throw Error('required method actual read missing '+t.ticket);
        const authorFinal=final(t.taskId,tr.turn_id),authorItems=toolRows(t.taskId,tr.turn_id);
        const actualTest=authorItems.some((x:any)=>x.type==='command_execution'&&/unittest|pytest|python.*test/i.test(JSON.stringify(x.payload)));
        const commits=range.commits.map((c:string)=>({sha:c,author:shell(worktree.path,['show','-s','--format=%an',c]),message:shell(worktree.path,['show','-s','--format=%s',c])}));
        const authorCommitted=commits.some((c:any)=>c.author===t.memberId);
        await drain(t.taskId,tr.run_id);
        const version=ledger.submitCommit(t.ticket,range.head,{range,changedPaths:changed,commits,authorCommitted,actualTest,authorFinal,runId:tr.run_id,turnId:tr.turn_id,workspace:worktree.path});
        seenAttempt.add(attempt.attempt_id);record('artifact',{ticket:t.ticket,author:t.memberId,version:version.version,sha:range.head,range,authorCommitted,actualTest});
        await createReview(ledger.readTicket(t.ticket));
        lastProgress=Date.now();
      }
      const jobs=db.prepare("SELECT * FROM d21_review_jobs WHERE state='queued'").all() as any[];
      for(const j of jobs){
        if(reviewSeen.has(j.task_id))continue;
        const tr=store.turn(j.turn_id);if(!tr||!['completed','failed','unknown','interrupted','canceled'].includes(tr.status))continue;
        if(tr.status!=='completed'){fatal='review terminal non-success '+j.ticket+' '+tr.status;break;}
        const t=ledger.readTicket(j.ticket),v=final(j.task_id,j.turn_id);const methods=checkMethods(j.task_id,j.turn_id);
        if(!methods||!v.value||v.value.sha!==j.sha||!['PASS','FAIL'].includes(v.value.verdict)||!Array.isArray(v.value.findings)||!v.value.findings.length)throw Error('invalid actual review '+j.ticket+' '+v.text.slice(-500));
        await drain(j.task_id,tr.run_id);const receipt=ledger.review(t.ticket,{reviewer:j.member_id,sha:j.sha,verdict:v.value.verdict,receiptId:j.turn_id,findings:v.value.findings});
        reviews.push({ticket:t.ticket,reviewer:j.member_id,sha:j.sha,response:v.value,receipt,runId:tr.run_id,turnId:j.turn_id});save('reviews.json',reviews);record('review',{ticket:t.ticket,sha:j.sha,reviewer:j.member_id,verdict:v.value.verdict,state:receipt.state,failCount:receipt.failCount});
        db.prepare("UPDATE d21_review_jobs SET state='finished' WHERE task_id=?").run(j.task_id);reviewSeen.add(j.task_id);
        if(receipt.state==='passed'){await integrate(ledger.readTicket(t.ticket));notify('d21-integrated-'+sha(t.ticket+j.sha).slice(0,32),'independent-review-and-integration',{ticket:t.ticket,verdict:'PASS',candidate:j.sha,integration:gitHead()});}
        else if(receipt.state==='rework'){requestRework(ledger.readTicket(t.ticket),v.value.findings);notify('d21-fail-'+sha(t.ticket+j.sha).slice(0,32),'independent-review',{ticket:t.ticket,verdict:'FAIL',sha:j.sha,findings:v.value.findings});}
        else {notify('d21-fault-'+sha(t.ticket+j.sha).slice(0,32),'execution-fault',{ticket:t.ticket,verdict:'FAIL',sha:j.sha,failCount:receipt.failCount});}
        lastProgress=Date.now();
      }
      for(const job of db.prepare('SELECT * FROM d21_rework_jobs').all() as any[]){const t=ledger.readTicket(job.ticket);if(t&&['rework','stale'].includes(t.state))await startRework(t,JSON.parse(job.findings_json));}
      // Kick queued independent reviewer tasks after lease releases; author admission remains on original M14 scheduler.
      for(const j of db.prepare("SELECT task_id FROM d21_review_jobs WHERE state='queued'").all() as any[])tasks.kick(j.task_id);
      const all=ledger.listTickets();
      if(all.length&&all.every((t:any)=>t.state==='integrated')&&lastOracleSha!==gitHead()){
        lastOracleSha=gitHead();oracleResult=runOracle();record('oracle',{pass:oracleResult.pass,passed:oracleResult.passed,total:oracleResult.total,failed:oracleResult.failed});
        notify('d21-oracle-'+lastOracleSha.slice(0,32),'objective-integration-tests',{integration:lastOracleSha,pass:oracleResult.pass,passed:oracleResult.passed,total:oracleResult.total,failed:oracleResult.failed});
        lastProgress=Date.now();
      }
      save('ledger-candidate.json',ledger.snapshot());
      if(delivery&&deliveryTurn&&store.turn(deliveryTurn)?.status==='completed'&&!store.turns(parentId).some(t=>['accepted','dispatching','started'].includes(t.status))&&active.size===0){terminalClean=true;break;}
      if(first&&['failed','unknown','interrupted'].includes(store.turn(first.turnId)?.status??'')){fatal='lead initial terminal non-success';break;}
      if(Date.now()-lastProgress>300000&&active.size===0&&all.some((t:any)=>t.state!=='integrated')){fatal='bounded no progress: '+JSON.stringify(status());break;}
      if(Date.now()-lastProgress>180000&&active.size===0&&all.length===0){fatal='lead accepted no delegation';break;}
      await delay(250);
    }
    expect(delivery&&terminalClean).toBeTruthy();expect(oracleResult?.pass).toBe(true);
  }catch(e){runError=String((e as Error).stack??e);record('fail',{error:runError,fatal});throw e;}
  finally{
    stopping=true;stopLive();await co.close();await runs.closeAll();
    const runRows=db.prepare('SELECT run_id,task_id,pid,process_started_at,state,error_code FROM capability_runs ORDER BY started_at').all() as any[];
    const drainProofs=[];for(const r of runRows)if(r.pid&&r.process_started_at){let d=false;try{d=await runs.drainNativeGroup(r.run_id);}catch{}drainProofs.push({runId:r.run_id,taskId:r.task_id,pid:r.pid,state:processes.state({pid:r.pid,startedAt:r.process_started_at}),groupDrained:d});}
    save('m14-ledger.json',{tasks:db.prepare('SELECT task_id,parent_task_id,selection_json,mode FROM agent_tasks').all(),turns:db.prepare('SELECT turn_id,task_id,status,source_kind,run_id,native_turn_id,accepted_at,started_at,ended_at,error_code FROM agent_turns ORDER BY accepted_at').all(),runs:runRows,delegations:db.prepare('SELECT delegation_id,parent_task_id,child_task_id,parent_run_id,request_key,delivery_state,target_json FROM agent_delegations').all(),attempts:db.prepare('SELECT * FROM agent_delegation_attempts').all(),bindings:db.prepare('SELECT binding_id,task_id,profile_id,native_id FROM agent_bindings').all(),workspaces:db.prepare('SELECT * FROM agent_workspaces').all(),intents:db.prepare('SELECT * FROM agent_intents').all()});
    const actualLeadInputs=db.prepare('SELECT turn_id,client_input_id,source_kind,input_ref,status FROM agent_turns WHERE task_id=? ORDER BY accepted_at,rowid').all(parentId);
    save('lead-inputs-actual.json',actualLeadInputs);save('calls.json',calls);save('usage.json',usage);save('ledger-candidate.json',ledger.snapshot());save('result.json',{delivery,terminalClean,runError,fatal,started,budget,peak,activeMax,queueObserved:queueSeen.size,oracleResult,drainProofs,ordinaryId,elapsedSeconds:(Date.now()-startedAt)/1000,originalRepositoryHeadAfter:shell(repo,['rev-parse','HEAD']),originalRepositoryUnchanged:shell(repo,['rev-parse','HEAD'])===baseline&&shell(repo,['status','--porcelain'])==='',finalIntegration:gitHead()});
    server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));db.close();
  }
},1900000);
