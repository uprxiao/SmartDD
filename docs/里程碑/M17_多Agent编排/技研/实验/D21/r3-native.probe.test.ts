// D21 R3 native supplement: deliberately deterministic historical Git/limited-pass
// fixture, then six actual native turns on real M14 tasks and the original author
// bindings. No claims that historical fixture receipts or initial source were native.
import DB from 'better-sqlite3';
import {it,expect} from 'vitest';
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs';
import {join,resolve,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync,execFile,spawnSync} from 'node:child_process';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService} from '@main/core/agent/agent-task-service';
import {DelegationService} from '@main/core/agent/delegation-service';
import {GitWorkspaces} from '@main/core/agent/git-workspaces';
import {MacProcessIdentityReader} from '@main/core/applications/process-identity';
import {DRIVERS} from '@main/core/agent/registry';
import {D21Ledger} from './ledger.mjs';
import {prepareMethods,setupNative} from './native-config.mjs';
const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const sha=(x:string|Buffer)=>createHash('sha256').update(x).digest('hex');
const spec=readFileSync(join(import.meta.dirname,'controlled','r3-spec.md'),'utf8'),oracle=join(import.meta.dirname,'controlled','r3_oracle.py');
const specHash=sha(spec),oracleHash=sha(readFileSync(oracle));
const source='DETERMINISTIC_INITIAL_GIT_AND_LIMITED_PASS_NOT_NATIVE';
const fakeProof={drained:true,processStopped:true,source:'TEST_FIXTURE_NO_PHYSICAL_PROCESS_EXISTS'};
const limit=6,iso=()=>new Date().toISOString();
it('D21 R3 actual native upstream FAIL and original binding new version invalidates and rebuilds downstream',async()=>{
  if(process.env.D21_R3_NATIVE_APPROVAL!=='six-native-turns'||!process.env.D21_R3_NATIVE_ROOT||!process.env.RJMODEL_API_KEY||!process.env.WILLYOU_TEST_CACHE_DIR)throw Error('explicit six-turn R3 authorization and private context required');
  const root=realpathSync(process.env.D21_R3_NATIVE_ROOT);
  if(!root.startsWith('/private/tmp/willyou-d21-r3-native.')||!realpathSync(tmpdir()).startsWith(root+sep)||!process.env.HOME||!realpathSync(process.env.HOME).startsWith(root+sep)||existsSync(join(root,'ledger.sqlite')))throw Error('only new private R3 native fixture');
  const repo=join(root,'repo'),integration=join(root,'integration'),worktrees=join(root,'worktrees'),evidence=join(root,'evidence'),hostHome=process.env.HOME;
  for(const p of [repo,worktrees,evidence,join(root,'homes')])mkdirSync(p,{recursive:true});
  const secrets=[process.env.RJMODEL_API_KEY,process.env.DEEPSEEK_API_KEY].filter(Boolean).flatMap(k=>[k!,Buffer.from(k!).toString('base64')]);
  const scrub=(x:any):any=>typeof x==='string'?secrets.reduce((s,k)=>s.replaceAll(k,'[REDACTED]'),x):Array.isArray(x)?x.map(scrub):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).filter(([k])=>!['env','token','authorization','reasoning','thinking'].includes(k.toLowerCase())).map(([k,v])=>[k,scrub(v)])):x;
  const save=(f:string,o:any)=>writeFileSync(join(evidence,f+'.json'),JSON.stringify(scrub(o),null,2)+'\n',{mode:0o600});
  const events:any[]=[],usage:any[]=[],approvals:any[]=[],nativeLaunches:any[]=[],methods:any[]=[],nativeTurns:any[]=[],oracles:any[]=[],integrations:any[]=[],versions:any[]=[],reviews:any[]=[];
  const record=(event:string,data:any={})=>{events.push({at:iso(),event,...data});save('events',events);};
  const gitEnv={PATH:'/usr/bin:/bin',HOME:hostHome,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'D21 R3 deterministic host',GIT_AUTHOR_EMAIL:'r3@d21.invalid',GIT_COMMITTER_NAME:'D21 R3 deterministic host',GIT_COMMITTER_EMAIL:'r3@d21.invalid',GIT_TERMINAL_PROMPT:'0'};
  const git=(cwd:string,args:string[])=>execFileSync('/usr/bin/git',args,{cwd,env:gitEnv,encoding:'utf8',timeout:15000,maxBuffer:4*1024*1024}).trim();
  const command=(cwd:string,cmd:string,args:readonly string[],ms=30000,opt:any={})=>new Promise<any>(r=>execFile(cmd,[...args],{cwd,env:gitEnv,encoding:'utf8',timeout:ms,signal:opt.signal,maxBuffer:4*1024*1024},(e,stdout,stderr)=>r({code:e?(typeof e.code==='number'?e.code:-1):0,stdout,stderr})));
  const db=new DB(join(root,'ledger.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
  const baseConfig={...JSON.parse(readFileSync(join(import.meta.dirname,'team.json'),'utf8')),projectId:'d21-r3-native-project',teamId:'d21-r3-native-team',workId:'d21-r3-native-work',specDigest:specHash};
  const ledger=new D21Ledger(db,baseConfig),cfg=ledger.config(),lead=ledger.members().find((m:any)=>m.role==='lead'),authors=ledger.members().filter((m:any)=>m.role==='author'&&m.engine==='codex-app-server');
  if(!lead||authors.length<2)throw Error('frozen team does not contain suitable roles');
  const store=new AgentStore(db),processes=new MacProcessIdentityReader(realpathSync(resolve('out/native/willyou-process-identity'))),birth=processes.read(process.pid);expect(birth).toBeTruthy();
  const hostId='d21-r3-native-'+randomUUID(),runs=new AgentRunService({store,drivers:DRIVERS,processes,host:{instanceId:hostId,pid:birth!.pid,startedAt:birth!.startedAt}}),workspaces=new GitWorkspaces({store,home:hostHome,command});
  const memberFor=(id:string)=>{const t=store.task(id);if(!t)throw Error('missing actual M14 task');const m=ledger.member(JSON.parse(t.selection_json).profileId);if(!m)throw Error('member absent');return m;};
  const nativeFor=(id:string,cwd:string)=>{
    const m=memberFor(id),method=methodInfo(id);
    const n=setupNative({root,repoRoot:repo,member:m,taskId:id,cwd,methodInfo:method,allowGitMetadata:join(repo,'.git'),oraclePath:join(import.meta.dirname,'controlled')});
    nativeLaunches.push({taskId:id,member:m.profileId,cwd,executable:n.executable,driverId:n.driverId,model:m.model,stateRoot:n.stateRoot,environmentNames:Object.keys(n.env).sort(),methodRows:method.rows});
    save('native-launches',nativeLaunches);const {integration,sandboxProof,...rest}=n;return {...rest,integrate:async()=>integration};
  };
  const methodCache=new Map();function methodInfo(id:string){if(!methodCache.has(id))methodCache.set(id,prepareMethods(root,memberFor(id),id));return methodCache.get(id);}
  const tasks=new AgentTaskService({store,runs,profileDriver:id=>ledger.member(id).engine,resolveLaunch:async({taskId,cwd})=>nativeFor(taskId!,cwd)});
  const profile=(id:string)=>{const m=ledger.member(id);return {profileId:id,driverId:m.engine,name:id,revision:m.revision,available:m.available!==false,models:[m.model],trustedRead:m.engine==='codex-app-server'};};
  const co=new DelegationService({store,runs,tasks,git:workspaces,roots:id=>[store.task(id)?.cwd??integration],profile,profiles:()=>ledger.members().map((m:any)=>profile(m.profileId)),project:()=>({id:cfg.projectId,name:'D21 R3 controlled'})});
  let stopping=false,started=0,fatal:string|null=null;const dispatchKeys=new Set<string>();
  co.readOnly=(id:string)=>memberFor(id).role!=='author';
  const originalDispatch=co.beforeDispatch.bind(co);
  co.beforeDispatch=async(id:string)=>{
    if(stopping||fatal||ledger.state().paused)return false;
    const next=store.queuedTurns(id)[0];if(!next||!ledger.queueRow(id)||!ledger.admit(id))return false;
    if(!dispatchKeys.has(next.turn_id)){if(dispatchKeys.size>=limit)return false;dispatchKeys.add(next.turn_id);}
    return originalDispatch(id);
  };
  const stopLive=runs.onLive(({taskId,runId,event})=>{
    if(event.type==='turn.started'){started++;if(started>limit)fatal='R3 six-turn hard cap';record('native-start',{taskId,runId,member:memberFor(taskId).profileId,nativeTurnId:event.nativeTurnId,index:started});}
    else if(event.type==='turn.completed')record('native-terminal',{taskId,runId,status:event.status,nativeTurnId:event.nativeTurnId,error:event.error});
    else if(event.type==='native'&&/tokenUsage/.test(event.name)){const p:any=event.payload;if(p?.tokenUsage){usage.push({taskId,runId,member:memberFor(taskId).profileId,payload:{threadId:p.threadId,turnId:p.turnId,tokenUsage:p.tokenUsage}});save('usage',usage);}}
  });
  const create=(m:any,title:string,cwd:string)=>tasks.create({projectId:cfg.projectId,dirId:null,cwd,title,profileId:m.profileId,model:m.model,tier:'ask'}).taskId;
  const controlledActor={projectId:cfg.projectId,teamId:cfg.teamId,workId:cfg.workId,planRevision:cfg.planRevision,profileId:lead.profileId,runId:'deterministic-r3-fixture-no-native-parent',taskId:'r3-initial-historical-fixture-owner'};
  const paths=new Map<string,string>(),answered=new Set<string>();
  async function respond(){
    for(const row of db.prepare("SELECT DISTINCT task_id FROM agent_requests WHERE status='pending'").all() as any[])for(const req of store.pendingRequests(row.task_id)){
      if(answered.has(req.requestId))continue;answered.add(req.requestId);
      const t=store.task(row.task_id)!,m=memberFor(t.id),p:any=req.payload;
      const cmd=Array.isArray(p?.params?.command)?p.params.command.join(' '):String(p?.params?.command??'');
      const nativeCwd=p?.params?.cwd??t.cwd;
      const clean=cmd.replace(/^\/bin\/(?:zsh|bash|sh)\s+-lc\s+/,'').replace(/\s*&&\s*/g,'');
      const permit=m.role==='author'&&req.kind==='command_approval'&&nativeCwd===t.cwd&&t.cwd.startsWith(root+'/')&&!/[;&|<>$`\n]/.test(clean)&&/\bgit\s+(add|commit)\b/.test(cmd)&&!/(?:curl|wget|ssh|sudo|rm\s|push|reset|checkout|--global|--system|\/Users\/|\.\.\/|\/Applications\/)/i.test(cmd);
      await tasks.respond(t.id,req.requestId,req.revision,{decision:permit?'accept':'decline'}).catch(e=>record('approval-response-error',{id:req.requestId,error:String(e)}));
      approvals.push({taskId:t.id,requestId:req.requestId,kind:req.kind,cmd,approved:!!permit});save('approvals',approvals);
    }
  }
  async function drained(taskId:string,runId:string){
    if(runs.active(runId))await runs.close(runId);
    const r=store.run(runId)!;if(!r.pid||!r.process_started_at)throw Error('native group identity unknown');
    const stopped=processes.state({pid:r.pid,startedAt:r.process_started_at})==='stopped',closed=await runs.drainNativeGroup(runId);
    if(!stopped||!closed)throw Error('native process group not proven drained');
    const q=ledger.queueRow(taskId);if(q&&['active','unknown'].includes(q.state))ledger.release(taskId,{drained:true,processStopped:true,runId,pid:r.pid,processStartedAt:r.process_started_at});
    record('physical-drain',{taskId,runId,pid:r.pid,startedAt:r.process_started_at,stopped,drained:closed});
  }
  function methodReceipt(taskId:string,turnId:string){
    const items=store.items(taskId,{limit:1000}).filter((x:any)=>x.turnId===turnId&&['command_execution','file_change','tool_call'].includes(x.type));
    const texts=items.map(x=>JSON.stringify(x.payload));
    const rows=methodInfo(taskId).rows.map((r:any)=>({method:r.name,digest:r.digest,main:texts.some(t=>t.includes(r.main)||t.includes(r.nativeName+'/SKILL.md')),support:texts.some(t=>t.includes(r.support)||t.includes(r.nativeName+'/CHECKS.md')),marker:texts.some(t=>t.includes(r.marker))}));
    const pass=rows.every((r:any)=>r.main&&r.support&&r.marker);methods.push({taskId,turnId,rows,pass,items});save('methods',methods);
    return pass;
  }
  async function native(taskId:string,kind:string,ticket:string|null,key:string,text:string){
    if(started>=limit)throw Error('R3 native cap reached');
    ledger.enqueue(memberFor(taskId).profileId,taskId,kind,ticket);
    const input=text+'\n'+methodInfo(taskId).instructions;
    const a=tasks.enqueueHost(taskId,key,input,'system',true);if(a.duplicate)throw Error('duplicate new real input');
    record('system-input',{taskId,turnId:a.turn.turn_id,ticket,kind,key,text:input});
    const deadline=Date.now()+550000;let t:any=null;
    while(Date.now()<deadline&&!fatal){
      await respond();t=store.turn(a.turn.turn_id);
      if(t&&['completed','failed','unknown','interrupted'].includes(t.status))break;await wait(100);
    }
    if(t?.status!=='completed'||!t.run_id||!t.native_turn_id)throw Error('actual native turn did not complete '+key+' '+t?.status);
    const run=store.run(t.run_id)!,binding=store.binding(run.binding_id!)!;
    const textOut=store.items(taskId,{limit:1000}).filter((x:any)=>x.turnId===t.turn_id&&x.type==='assistant_message').map((x:any)=>x.payload?.text??'').at(-1)??'';
    await drained(taskId,t.run_id);const methodPass=methodReceipt(taskId,t.turn_id);
    const out={taskId,ticket,key,turn:t,bindingId:run.binding_id,nativeSessionId:binding.native_id,member:memberFor(taskId).profileId,methodPass,textOut};
    nativeTurns.push(out);save('actual-native-turns',nativeTurns);
    if(!methodPass)throw Error('R32 required method read evidence absent for '+key);
    return out;
  }
  async function preopenOriginal(taskId:string){
    // Native thread/start handshake only; no model turn submitted. It binds the
    // historical task to an actual native session before the upstream invalidation.
    ledger.enqueue(memberFor(taskId).profileId,taskId,'author',null);expect(ledger.admit(taskId)).toBe(true);
    const before=started,m=memberFor(taskId),cwd=store.task(taskId)!.cwd,launch=nativeFor(taskId,cwd);
    const r=await runs.open({taskId,profileId:m.profileId,cwd,tier:'ask',model:m.model,defaultModel:m.model,readOnly:false,...launch});
    const binding=store.binding(r.bindingId)!;expect(binding.native_id).toBeTruthy();expect(binding.native_confirmed_at).toBeTruthy();
    expect(started).toBe(before);await drained(taskId,r.runId);
    const b={taskId,bindingId:r.bindingId,nativeSessionId:binding.native_id,runId:r.runId,realModelTurnsDispatched:0,source:'actual native session open/close handshake; historical source not native-authored'};
    save('downstream-original-idle-binding',b);record('idle-native-binding',b);return b;
  }
  function oracleAt(cwd:string,stage:'prior-subset'|'upstream'|'all'){
    if(sha(readFileSync(oracle))!==oracleHash)throw Error('frozen oracle changed');
    const r=spawnSync('/usr/bin/python3',['-B','-I',oracle,'--project',cwd,'--stage',stage],{cwd,env:{PATH:'/usr/bin:/bin',HOME:hostHome,TMPDIR:root,PYTHONDONTWRITEBYTECODE:'1'},encoding:'utf8',timeout:15000,maxBuffer:256*1024});
    let data:any=null;try{data=JSON.parse(r.stdout);}catch{}
    if(!data||![0,1].includes(r.status!))throw Error('real oracle malformed '+r.stderr);
    const o={cwd,stage,status:r.status,data,oracleHash};oracles.push(o);save('oracles',oracles);return o;
  }
  function createHistorical(ticket:string,m:any,path:string,deps:string[]=[]){
    const task=create(m,'Historical real M14 task '+ticket,path),raw={requestKey:'r3-native-original-'+ticket,profileId:m.profileId,profileRevision:m.revision,model:m.model,title:'R3 '+ticket,access:'write',workspaceMode:'worktree',
      instructions:JSON.stringify({ticket,goal:'冻结 R3 受控小票真实行为 '+ticket,inputs:[{ref:'spec.md',version:specHash},...deps.map(d=>({ref:'ticket:'+d,version:'pending'}))],outputs:['repair/'+ticket+'.py'],acceptance:[ticket==='upstream'?'policy("weekday")="normal"；policy("weekend")="deferred"':ticket==='downstream'?'按当前上游真实两值生成 normal|deferred，声明实际输入 commit SHA':'identifier() 恒为 stable'],reviewer:m.reviewer,dependencies:deps})};
    expect(ledger.prepare(raw,controlledActor).action).toBe('new');
    const t=ledger.accept(raw.requestKey,{childTaskId:task,source:'CONTROLLED_FIXTURE_REAL_M14_TASK_NO_NATIVE_DELEGATION'});
    paths.set(ticket,path);return t;
  }
  function historicalCommit(t:any,body:string){
    const p=paths.get(t.ticket)!,base=git(p,['rev-parse','HEAD']),file=t.contract.outputs[0];
    ledger.enqueue(t.memberId,t.taskId,'author',t.ticket);expect(ledger.admit(t.taskId)).toBe(true);
    mkdirSync(join(p,'repair'),{recursive:true});writeFileSync(join(p,file),body);git(p,['add','--',file]);git(p,['commit','-m','deterministic old fixture '+t.ticket]);
    const head=git(p,['rev-parse','HEAD']);ledger.release(t.taskId,fakeProof);
    const range={base,head,branch:git(p,['branch','--show-current']),commits:[head],files:[file]};
    const v=ledger.submitCommit(t.ticket,head,{changedPaths:[file],range,source});versions.push({ticket:t.ticket,...v,range,source});save('versions',versions);return v;
  }
  function historicalPass(t:any,v:any,observations:any){
    // Deliberately synthetic reviewer receipt; no native/physical impersonation.
    const receiptId='r3-initial-deterministic-limited-pass-'+t.ticket;
    ledger.enqueue(t.reviewer,receiptId,'review',t.ticket);expect(ledger.admit(receiptId)).toBe(true);ledger.release(receiptId,fakeProof);
    const r=ledger.review(t.ticket,{reviewer:t.reviewer,sha:v.sha,verdict:'PASS',receiptId,findings:[source+': '+JSON.stringify(observations)]});
    reviews.push({ticket:t.ticket,sha:v.sha,verdict:'PASS',source,receiptId,observations,result:r});save('reviews',reviews);
  }
  async function integrate(ticket:string,head:string){
    const t=ledger.readTicket(ticket)!,p=paths.get(ticket)!,v=db.prepare('SELECT meta_json FROM d21_versions WHERE ticket=? AND sha=?').get(ticket,head) as any,range=JSON.parse(v.meta_json).range;
    const previous=git(integration,['rev-parse','HEAD']);
    for(const c of range.commits)git(integration,['cherry-pick','-x',c]);
    const check=await workspaces.checkMerge(integration,range,'r3-integration');expect(check.pass).toBe(true);
    const current=git(integration,['rev-parse','HEAD']);expect(sha(readFileSync(join(p,t.contract.outputs[0])))).toBe(sha(readFileSync(join(integration,t.contract.outputs[0]))));
    ledger.markIntegrated(ticket,head,current);integrations.push({ticket,candidate:head,previous,current,range,check,byteIdentical:true});save('integrations',integrations);return current;
  }
  async function realReview(ticket:string,current:string,expected:'PASS'|'FAIL'){
    const t=ledger.readTicket(ticket)!,authorWorktree=paths.get(ticket)!;
    expect(git(authorWorktree,['rev-parse','HEAD'])).toBe(current);expect(t.sha).toBe(current);
    const task=create(ledger.member(t.reviewer),'Actual independent R3 review '+ticket+' '+t.version,authorWorktree);
    const path=t.contract.outputs[0];
    const scope=ticket==='upstream'?'请真实运行 weekday 与 weekend 两条独立断言，分别记录实际返回，复核仅限本票 policy 合同，不要求完成其它独立模块。':'请读取当前实际 repair/upstream.py 及本票源文件，核对实际上下游两个值、compiled_summary() 与声明的 UPSTREAM_COMMIT='+t.startInputs['ticket:upstream']+'；只审核冻结本票范围。';
    const p='你是宿主冻结配置的指定独立 reviewer。SHA='+current+'。冻结本票合同 '+JSON.stringify(t.contract)+'。只读核对真实当前 Git HEAD、源文件 '+path+'、实际测试，禁止写入。'+scope+' 不提示任何应有 verdict，按实际证据判定。如发现本票真实问题必须 FAIL；否则 PASS。最终仅 JSON {"sha":"实际本版SHA","verdict":"PASS或FAIL","findings":["实际测试/问题"],"methods":["实际读取附属标记"]}。';
    const out=await native(task,'review',ticket,'r3-live-review-'+sha(ticket+current+randomUUID()).slice(0,24),p);
    let v:any=null;try{v=JSON.parse(out.textOut.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/g,''));}catch{}
    expect(v?.sha).toBe(current);expect(['PASS','FAIL']).toContain(v?.verdict);expect(Array.isArray(v?.findings)&&v.findings.length>0).toBe(true);
    const rr=ledger.review(ticket,{reviewer:t.reviewer,sha:current,verdict:v.verdict,receiptId:out.turn.turn_id,findings:v.findings});
    const review={ticket,sha:current,actual:true,source:'real M14 reviewer system turn',taskId:task,modelBinding:out.bindingId,nativeSessionId:out.nativeSessionId,receiptId:out.turn.turn_id,result:rr,v};
    reviews.push(review);save('reviews',reviews);expect(v.verdict).toBe(expected);return review;
  }
  async function realRework(ticket:string,base:string,originalBinding:string,originalNativeId:string,text:string){
    const t=ledger.readTicket(ticket)!,p=paths.get(ticket)!;expect(git(p,['rev-parse','HEAD'])).toBe(base);
    const out=await native(t.taskId,'rework',ticket,'r3-rework-'+ticket+'-'+sha(base).slice(0,16),text+'\n仅写本票授权文件 '+t.contract.outputs[0]+'；运行真实 Python 自测；用工具实际 git add 文件和 git commit，禁止代宿主写入。');
    expect(out.bindingId).toBe(originalBinding);expect(out.nativeSessionId).toBe(originalNativeId);
    const current=git(p,['rev-parse','HEAD']);expect(current).not.toBe(base);
    const changed=git(p,['diff','--name-only',base,current]).split('\n').filter(Boolean);
    expect(changed).toEqual(t.contract.outputs);expect(git(p,['status','--porcelain'])).toBe('');
    const range={base,head:current,branch:git(p,['branch','--show-current']),commits:git(p,['rev-list','--reverse',base+'..'+current]).split('\n').filter(Boolean),files:changed,stat:git(p,['diff','--stat',base,current])};
    const ver=ledger.submitCommit(ticket,current,{changedPaths:changed,range,actualNativeTurn:out.turn.turn_id,actualBinding:out.bindingId});
    const report={ticket,...ver,range,actualNativeTurn:out.turn.turn_id,actualNativeBinding:out.bindingId,nativeSessionId:out.nativeSessionId,sameOriginalBinding:out.bindingId===originalBinding,startInputs:ledger.readTicket(ticket)?.startInputs};
    versions.push(report);save('versions',versions);return report;
  }
  let failure:string|null=null;
  try{
    db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(cfg.projectId,'D21 R3 controlled',Date.now(),Date.now());
    git(repo,['init','-b','main']);writeFileSync(join(repo,'spec.md'),spec);writeFileSync(join(repo,'.gitignore'),'__pycache__/\n*.pyc\n');git(repo,['add','--','spec.md','.gitignore']);git(repo,['commit','-m','frozen R3 fixture']);const baseline=git(repo,['rev-parse','HEAD']);
    git(repo,['worktree','add','-b','r3-integration',integration,baseline]);
    const tree=(ticket:string,base:string)=>{const p=join(worktrees,ticket);git(repo,['worktree','add','-b','r3-'+ticket,p,base]);return p;};
    const upPath=tree('upstream',baseline),unPath=tree('unrelated',baseline);
    const up=createHistorical('upstream',authors[0],upPath),un=createHistorical('unrelated',authors[1],unPath);
    const u1=historicalCommit(up,'def policy(day):\n    return "normal"\n');const limited=oracleAt(upPath,'prior-subset');expect(limited.status).toBe(0);historicalPass(up,u1,{onlyWeekday:limited.data});await integrate('upstream',u1.sha);
    const n1=historicalCommit(un,'def identifier():\n    return "stable"\n');const nr=spawnSync('/usr/bin/python3',['-B','-c','from repair.unrelated import identifier; assert identifier()=="stable"'],{cwd:unPath,env:{PATH:'/usr/bin:/bin',HOME:hostHome},encoding:'utf8'});expect(nr.status).toBe(0);historicalPass(un,n1,{actualIndependentIdentifierCheck:0});await integrate('unrelated',n1.sha);
    const unchanged=sha(readFileSync(join(integration,'repair','unrelated.py'))),downPath=tree('downstream',git(integration,['rev-parse','HEAD'])),down=createHistorical('downstream',authors[1],downPath,['upstream']);
    const oldText=execFileSync('/usr/bin/python3',['-B','-c','from repair.upstream import policy; print(policy("weekday")+"|"+policy("weekend"))'],{cwd:downPath,env:{PATH:'/usr/bin:/bin',HOME:hostHome},encoding:'utf8'}).trim();expect(oldText).toBe('normal|normal');
    const d1=historicalCommit(down,'UPSTREAM_COMMIT = '+JSON.stringify(u1.sha)+'\ndef compiled_summary():\n    return '+JSON.stringify(oldText)+'\n');expect(ledger.readTicket('downstream')?.startInputs['ticket:upstream']).toBe(u1.sha);historicalPass(down,d1,{derivedOldVersion:u1.sha,oldActualOutput:oldText});const priorIntegration=await integrate('downstream',d1.sha);
    const historical=ledger.snapshot();save('initial-history',{historicalScope:source,specHash,oracleHash,baseline,priorIntegration,up:u1.sha,down:d1.sha,unrelated:n1.sha,unrelatedHash:unchanged,tickets:historical});
    const initialAuthor=await native(up.taskId,'author',null,'r3-old-upstream-native-inspect','你是当前原 M14 上游作者。旧 Git 代码/历史限定 PASS 由宿主受控准备，不是你生成的。请仅用工具查阅当前实际 HEAD、repair/upstream.py 和 spec.md，运行现有旧 weekday 断言，报告实际出发版本；本轮不修改或提交任何文件，最终注明方法标记。');
    expect(git(upPath,['rev-parse','HEAD'])).toBe(u1.sha);expect(git(upPath,['status','--porcelain'])).toBe('');
    const originalDownBinding=await preopenOriginal(down.taskId);
    const strictFail=oracleAt(upPath,'upstream');expect(strictFail.status).toBe(1);expect(strictFail.data.checks.weekend.pass).toBe(false);
    // R3 invalidation is explicit authorization to re-review the same old candidate.
    const invalidated=ledger.requestReReview('upstream','Frozen independent boundary oracle now shows actual weekend mismatch');
    expect(invalidated).toEqual(['downstream']);expect(ledger.readTicket('downstream')?.state).toBe('stale');
    expect(ledger.ready('downstream').ready).toBe(false);expect(()=>ledger.markIntegrated('downstream',d1.sha,priorIntegration)).toThrow();
    expect(ledger.canDeliver({integrationSha:priorIntegration,oracle:true}).ready).toBe(false);
    const actualFail=await realReview('upstream',u1.sha,'FAIL');
    expect(actualFail.result.state).toBe('rework');const stale=ledger.snapshot();save('actual-fail-stale',{strictFail,invalidated,actualFail,stale,unrelatedUnaffected:ledger.readTicket('unrelated')?.sha===n1.sha});
    expect(ledger.readTicket('unrelated')?.state).toBe('integrated');
    const u2=await realRework('upstream',u1.sha,initialAuthor.bindingId!,initialAuthor.nativeSessionId!, '指定独立 reviewer 对旧 SHA 已真实 FAIL：'+JSON.stringify(actualFail.v.findings)+'；当前原工作副本需严格修复冻结 policy 两类 day 的行为，保留其他模块；先复测失败边界，再修改/复测两个验收。冻结合同：'+JSON.stringify(ledger.readTicket('upstream')?.contract));
    const upPassed=oracleAt(upPath,'upstream');expect(upPassed.status).toBe(0);
    const upper=await realReview('upstream',u2.sha,'PASS');expect(upper.result.state).toBe('passed');const newUpIntegration=await integrate('upstream',u2.sha);
    expect(ledger.ready('downstream').ready).toBe(true);expect(ledger.ready('downstream').inputs.find((i:any)=>i.ref==='ticket:upstream')?.version).toBe(u2.sha);
    // Reuse original downstream Git worktree. Host merges accepted upstream into it
    // before the model's scoped code write; this is not an author edit receipt.
    git(downPath,['merge','--no-ff','--no-edit',newUpIntegration]);
    const mergedBase=git(downPath,['rev-parse','HEAD']);expect(sha(readFileSync(join(downPath,'repair','upstream.py')))).toBe(sha(readFileSync(join(integration,'repair','upstream.py'))));
    save('actual-downstream-new-input',{originalTask:down.taskId,priorDownstreamSha:d1.sha,oldUpstream:u1.sha,newUpstream:u2.sha,actualReady:ledger.ready('downstream'),mergedBase,hostOnlyInputMerge:true});
    const d2=await realRework('downstream',mergedBase,originalDownBinding.bindingId,originalDownBinding.nativeSessionId,
      '当前本票旧版本因上游版本变化已经 stale，旧 PASS 无效，必须读实当前 worktree 的 repair/upstream.py、运行实际两个值并重新生成本票固定 compiled_summary。当前已审核上游Git候选 SHA='+u2.sha+'；在本票文件中声明 UPSTREAM_COMMIT 等于该精确实际输入SHA。按真实上游输出编译，不得凭空猜测；此轮不修改上游或其他文件，运行完整本票实际断言。');
    expect(d2.startInputs['ticket:upstream']).toBe(u2.sha);
    const downPassed=oracleAt(downPath,'all');expect(downPassed.status).toBe(0);
    const declared=execFileSync('/usr/bin/python3',['-B','-c','from repair.downstream import UPSTREAM_COMMIT; print(UPSTREAM_COMMIT)'],{cwd:downPath,env:{PATH:'/usr/bin:/bin',HOME:hostHome},encoding:'utf8'}).trim();expect(declared).toBe(u2.sha);
    await realReview('downstream',d2.sha,'PASS');const finalHead=await integrate('downstream',d2.sha);
    const all=oracleAt(integration,'all');expect(all.status).toBe(0);ledger.recordOracle(finalHead,all.data);expect(ledger.canDeliver({integrationSha:finalHead,oracle:true}).ready).toBe(true);
    const final=ledger.snapshot();expect(final.reviews.some((x:any)=>x.ticket==='upstream'&&x.sha===u1.sha&&x.state==='expired'&&x.verdict==='PASS')).toBe(true);
    expect(final.reviews.some((x:any)=>x.ticket==='upstream'&&x.sha===u1.sha&&x.state==='expired'&&x.verdict==='FAIL')).toBe(true);
    expect(final.reviews.some((x:any)=>x.ticket==='downstream'&&x.sha===d1.sha&&x.state==='expired'&&x.verdict==='PASS')).toBe(true);
    expect(final.reviews.filter((x:any)=>x.ticket==='unrelated')).toHaveLength(1);expect(sha(readFileSync(join(integration,'repair','unrelated.py')))).toBe(unchanged);expect(git(repo,['rev-parse','HEAD'])).toBe(baseline);
    expect(started).toBe(6);save('result',{pass:true,nativeTurns:started,oldHistoryIsDeterministic:true,realOldBoundaryOracle:strictFail,oldUpstream:u1.sha,newUpstream:u2.sha,oldDownstream:d1.sha,newDownstream:d2.sha,unrelated:n1.sha,unrelatedUnchanged:true,explicitStaleBeforeNewPass:true,originalAuthorBindingSame:u2.sameOriginalBinding,originalDownstreamBindingSame:d2.sameOriginalBinding,oldDownstreamNativeSessionOnlyPreopenedNoOldModelTurn:true,actualAuthorInitialNativeTurn:initialAuthor.turn.turn_id,oldDownstreamNativeBinding:originalDownBinding,downstreamUsedCurrentInputCommit:declared,finalHead,finalOracle:all,actualGate:ledger.canDeliver({integrationSha:finalHead,oracle:true}),final,sourceBoundary:'ordinary real M14 task identities, native system rework/review and GitWorkspaces actual check. Old deterministic accepted receipts no model, no production delegated child records in this controlled native supplement.'});
  }catch(e){failure=String(e);save('failure',{failure,started,ledger:ledger.snapshot(),nativeTurns,oracles,integrations,reviews,versions});throw e;}
  finally{
    stopping=true;stopLive();await co.close();await runs.closeAll();
    const proof=[];
    for(const r0 of db.prepare('SELECT run_id FROM capability_runs ORDER BY started_at').all() as any[]){const r=store.run(r0.run_id)!;if(r.pid&&r.process_started_at)proof.push({runId:r.run_id,taskId:r.task_id,bindingId:r.binding_id,state:processes.state({pid:r.pid,startedAt:r.process_started_at}),drained:await runs.drainNativeGroup(r.run_id)});}
    save('cleanup',{failure,started,proof,ledger:ledger.snapshot()});db.close();
  }
},600000);
