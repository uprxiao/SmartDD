// R3 same-root recovery after known pre-dispatch Codex idle-session loss.
// Only two additional actual native turns, same original downstream task/worktree,
// new compatibility binding and system input key; never claim old idle session reused.
import DB from 'better-sqlite3';
import {it,expect} from 'vitest';
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs';
import {join,resolve,sep} from 'node:path';
import {tmpdir} from 'node:os';
import {execFile,execFileSync,spawnSync} from 'node:child_process';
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
const sha=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex'),iso=()=>new Date().toISOString();
it('D21-R3 known unstarted failure recovery with new binding on same original task, real rebuild and review',async()=>{
  if(process.env.D21_R3_NATIVE_RECOVERY_APPROVAL!=='two-more-native-turns'||!process.env.D21_R3_NATIVE_RECOVERY_ROOT||!process.env.RJMODEL_API_KEY)throw Error('explicit same-root two-turn known failure recovery approval required');
  const root=realpathSync(process.env.D21_R3_NATIVE_RECOVERY_ROOT);
  if(!root.startsWith('/private/tmp/willyou-d21-r3-native.')||!realpathSync(tmpdir()).startsWith(root+sep)||!process.env.HOME||!realpathSync(process.env.HOME).startsWith(root+sep))throw Error('unsafe original private R3 root');
  const e=join(root,'evidence'),repo=join(root,'repo'),integration=join(root,'integration'),hostHome=process.env.HOME;
  if(existsSync(join(e,'recovery-events.json'))||existsSync(join(e,'recovery-result.json')))throw Error('previous recovery exists, no automatic duplicate');
  const original=JSON.parse(readFileSync(join(e,'initial-history.json'),'utf8')),failure=JSON.parse(readFileSync(join(e,'failure.json'),'utf8')),known=JSON.parse(readFileSync(join(e,'known-startup-failure.json'),'utf8')),priorCleanup=JSON.parse(readFileSync(join(e,'cleanup.json'),'utf8')),newInput=JSON.parse(readFileSync(join(e,'actual-downstream-new-input.json'),'utf8'));
  expect(priorCleanup.started).toBe(4);expect(known.actualModelTurnNotDispatched).toBe(true);expect(known.knownStartupFailure).toBe(true);
  const secrets=[process.env.RJMODEL_API_KEY,process.env.DEEPSEEK_API_KEY].filter(Boolean).flatMap(k=>[k!,Buffer.from(k!).toString('base64')]);
  const scrub=(x:any):any=>typeof x==='string'?secrets.reduce((s,k)=>s.replaceAll(k,'[REDACTED]'),x):Array.isArray(x)?x.map(scrub):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).filter(([k])=>!['env','token','authorization','reasoning','thinking'].includes(k.toLowerCase())).map(([k,v])=>[k,scrub(v)])):x;
  const save=(f:string,v:any)=>writeFileSync(join(e,'recovery-'+f+'.json'),JSON.stringify(scrub(v),null,2)+'\n',{mode:0o600});
  const events:any[]=[],usage:any[]=[],methods:any[]=[],nativeTurns:any[]=[],launches:any[]=[],approvals:any[]=[];
  const record=(event:string,data:any={})=>{events.push({at:iso(),event,...data});save('events',events);};
  const gitEnv={PATH:'/usr/bin:/bin',HOME:hostHome,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_AUTHOR_NAME:'D21 R3 recovery host',GIT_AUTHOR_EMAIL:'r3@d21.invalid',GIT_COMMITTER_NAME:'D21 R3 recovery host',GIT_COMMITTER_EMAIL:'r3@d21.invalid',GIT_TERMINAL_PROMPT:'0'};
  const git=(cwd:string,args:string[])=>execFileSync('/usr/bin/git',args,{cwd,env:gitEnv,encoding:'utf8',timeout:15000,maxBuffer:4*1024*1024}).trim();
  const command=(cwd:string,cmd:string,args:readonly string[],ms=30000,opt:any={})=>new Promise<any>(r=>execFile(cmd,[...args],{cwd,env:gitEnv,encoding:'utf8',timeout:ms,signal:opt.signal,maxBuffer:4*1024*1024},(x,stdout,stderr)=>r({code:x?(typeof x.code==='number'?x.code:-1):0,stdout,stderr})));
  const db=new DB(join(root,'ledger.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
  const ledger=new D21Ledger(db),cfg=ledger.config(),store=new AgentStore(db),processes=new MacProcessIdentityReader(realpathSync(resolve('out/native/willyou-process-identity'))),birth=processes.read(process.pid);expect(birth).toBeTruthy();
  const hostId='d21-r3-known-failure-recovery-'+randomUUID(),runs=new AgentRunService({store,drivers:DRIVERS,processes,host:{instanceId:hostId,pid:birth!.pid,startedAt:birth!.startedAt}}),workspace=new GitWorkspaces({store,home:hostHome,command});
  const priorRuns=(db.prepare('SELECT run_id FROM capability_runs ORDER BY started_at').all() as any[]).map(x=>store.run(x.run_id)!);
  for(const row of priorRuns){if(!row.pid||!row.process_started_at)throw Error('prior run physical identity unavailable');const b={pid:row.pid,startedAt:row.process_started_at};expect(processes.state(b)).toBe('stopped');expect(processes.ownedGroup(b)?.state).toBe('stopped');}
  expect(store.recoverOrphanRuns(hostId)).toEqual([]);expect(ledger.state().paused).toBe(1);
  const before=ledger.readTicket('downstream')!,up=ledger.readTicket('upstream')!,un=ledger.readTicket('unrelated')!;
  expect(before.taskId).toBe(newInput.originalTask);expect(before.state).toBe('running');expect(before.version).toBe(1);expect(before.sha).toBe(original.down);
  expect(up.state).toBe('integrated');expect(up.sha).toBe(newInput.newUpstream);expect(un.state).toBe('integrated');expect(un.sha).toBe(original.unrelated);
  expect(before.startInputs['ticket:upstream']).toBe(up.sha);expect(ledger.ready('downstream').inputs.find((i:any)=>i.ref==='ticket:upstream')?.version).toBe(up.sha);
  const old=store.turn(known.failedM14Input.turn_id)!;expect(old.status).toBe('failed');expect(old.native_turn_id).toBeNull();expect(old.run_id).toBeNull();
  const failedRun=store.run(known.downstreamActualRuns.at(-1).run_id)!;expect(failedRun.state).toBe('failed');expect(failedRun.error_code).toBe('REJECTED');
  const oldBinding=store.binding(failedRun.binding_id!)!;expect(oldBinding.native_id).toBe(known.priorPreopen.nativeSessionId);
  const actualWorktree=store.task(before.taskId)!.cwd;expect(git(actualWorktree,['rev-parse','HEAD'])).toBe(newInput.mergedBase);
  expect(git(actualWorktree,['status','--porcelain'])).toBe('');expect(sha(readFileSync(join(actualWorktree,'repair','upstream.py')))).toBe(sha(readFileSync(join(integration,'repair','upstream.py'))));
  const memberFor=(id:string)=>ledger.member(JSON.parse(store.task(id)!.selection_json).profileId);
  const cache=new Map();function methodInfo(id:string){if(!cache.has(id))cache.set(id,prepareMethods(root,memberFor(id),id));return cache.get(id);}
  const tasks=new AgentTaskService({store,runs,profileDriver:id=>ledger.member(id).engine,resolveLaunch:async({taskId,cwd})=>{
    const id=taskId!,m=memberFor(id),method=methodInfo(id);
    const n=setupNative({root,repoRoot:repo,member:m,taskId:id,cwd,methodInfo:method,allowGitMetadata:join(repo,'.git'),oraclePath:join(import.meta.dirname,'controlled')});
    const {integration:ng,sandboxProof,...rest}=n;
    // The old confirmed idle native thread is actually absent. A different
    // compatibility identity creates a genuinely different native binding,
    // retaining old binding and known-failed input records in M14.
    const compatibility=id===before.taskId?{...n.compatibility,r3Recovery:'explicit-known-idle-thread-not-found-v2'}:n.compatibility;
    launches.push({taskId:id,member:m.profileId,cwd,driverId:n.driverId,version:n.executable.version,stateRoot:n.stateRoot,model:m.model,compatibility,methodRows:method.rows});save('launches',launches);
    return {...rest,compatibility,integrate:async()=>ng};
  }});
  const profile=(id:string)=>{const m=ledger.member(id);return {profileId:id,driverId:m.engine,name:id,revision:m.revision,available:m.available!==false,models:[m.model],trustedRead:m.engine==='codex-app-server'};};
  const co=new DelegationService({store,runs,tasks,git:workspace,roots:id=>[store.task(id)?.cwd??integration],profile,profiles:()=>ledger.members().map((m:any)=>profile(m.profileId)),project:()=>({id:cfg.projectId,name:'R3 known pre-dispatch recovery'})});
  let stopping=false,started=0,fatal:string|null=null;const dispatch=new Set<string>();
  co.readOnly=id=>memberFor(id).role!=='author';
  const ori=co.beforeDispatch.bind(co);co.beforeDispatch=async id=>{
    if(stopping||fatal||ledger.state().paused)return false;
    const turn=store.queuedTurns(id)[0];if(!turn||!ledger.queueRow(id)||!ledger.admit(id))return false;
    if(!dispatch.has(turn.turn_id)){if(dispatch.size>=2)return false;dispatch.add(turn.turn_id);}
    return ori(id);
  };
  const stopLive=runs.onLive(({taskId,runId,event})=>{
    if(event.type==='turn.started'){started++;if(started>2)fatal='hard recovery two-native-turn cap';record('native-start',{taskId,runId,member:memberFor(taskId).profileId,nativeTurnId:event.nativeTurnId});}
    if(event.type==='turn.completed')record('native-terminal',{taskId,runId,status:event.status,nativeTurnId:event.nativeTurnId,error:event.error});
    if(event.type==='native'&&/tokenUsage/.test(event.name)){const p:any=event.payload;if(p?.tokenUsage){usage.push({taskId,runId,payload:{threadId:p.threadId,turnId:p.turnId,tokenUsage:p.tokenUsage}});save('usage',usage);}}
  });
  const answered=new Set<string>();
  async function respond(){for(const row of db.prepare("SELECT DISTINCT task_id FROM agent_requests WHERE status='pending'").all() as any[])for(const req of store.pendingRequests(row.task_id)){
    if(answered.has(req.requestId))continue;answered.add(req.requestId);
    const task=store.task(row.task_id)!,p:any=req.payload,m=memberFor(task.id),cmd=Array.isArray(p?.params?.command)?p.params.command.join(' '):String(p?.params?.command??'');
    const clean=cmd.replace(/^\/bin\/(?:zsh|bash|sh)\s+-lc\s+/,'').replace(/\s*&&\s*/g,'');
    const allow=m.role==='author'&&req.kind==='command_approval'&&(p?.params?.cwd??task.cwd)===actualWorktree&&task.cwd===actualWorktree&&!/[;&|<>$`\n]/.test(clean)&&/\bgit\s+(add|commit)\b/.test(cmd)&&!/(?:curl|wget|ssh|sudo|rm\s|push|reset|checkout|--global|--system|\/Users\/|\.\.\/|\/Applications\/)/i.test(cmd);
    await tasks.respond(task.id,req.requestId,req.revision,{decision:allow?'accept':'decline'}).catch(x=>record('approval-error',{requestId:req.requestId,error:String(x)}));approvals.push({taskId:task.id,requestId:req.requestId,cmd,approved:!!allow});save('approvals',approvals);
  }}
  async function drain(taskId:string,runId:string){
    if(runs.active(runId))await runs.close(runId);
    const row=store.run(runId)!;const stopped=!!row.pid&&!!row.process_started_at&&processes.state({pid:row.pid,startedAt:row.process_started_at})==='stopped',drained=await runs.drainNativeGroup(runId);
    if(!stopped||!drained)throw Error('physical group not drained');
    ledger.release(taskId,{processStopped:true,drained:true,runId,pid:row.pid,processStartedAt:row.process_started_at});record('physical-drain',{taskId,runId,stopped,drained});
  }
  async function actual(taskId:string,kind:string,key:string,text:string){
    ledger.enqueue(memberFor(taskId).profileId,taskId,kind,'downstream');
    const input=text+'\n'+methodInfo(taskId).instructions,received=tasks.enqueueHost(taskId,key,input,'system',true);
    expect(received.duplicate).toBe(false);record('system-input',{taskId,key,turnId:received.turn.turn_id,text:input});
    const deadline=Date.now()+550000;let t:any=null;
    while(Date.now()<deadline&&!fatal){await respond();t=store.turn(received.turn.turn_id);if(t&&['completed','failed','unknown','interrupted'].includes(t.status))break;await wait(100);}
    if(t?.status!=='completed'||!t.run_id||!t.native_turn_id)throw Error('actual recovery native turn failed '+String(t?.status));
    const r=store.run(t.run_id)!,binding=store.binding(r.binding_id!)!;
    const items=store.items(taskId,{limit:1000}).filter((i:any)=>i.turnId===t.turn_id&&['command_execution','file_change','tool_call'].includes(i.type)),textRows=items.map((i:any)=>JSON.stringify(i.payload));
    const markerRows=methodInfo(taskId).rows.map((m:any)=>({method:m.name,digest:m.digest,main:textRows.some(s=>s.includes(m.main)||s.includes(m.nativeName+'/SKILL.md')),support:textRows.some(s=>s.includes(m.support)||s.includes(m.nativeName+'/CHECKS.md')),marker:textRows.some(s=>s.includes(m.marker))}));
    const pass=markerRows.every((r:any)=>r.main&&r.support&&r.marker);
    const textOut=store.items(taskId,{limit:1000}).filter((i:any)=>i.turnId===t.turn_id&&i.type==='assistant_message').map((i:any)=>i.payload?.text??'').at(-1)??'';
    await drain(taskId,t.run_id);methods.push({taskId,turnId:t.turn_id,pass,rows:markerRows,items});save('methods',methods);
    const out={taskId,turn:t,bindingId:r.binding_id,nativeSessionId:binding.native_id,member:memberFor(taskId).profileId,methodPass:pass,textOut};
    nativeTurns.push(out);save('native-turns',nativeTurns);if(!pass)throw Error('method read receipt absent; do not accept new artifact');
    return out;
  }
  let error:string|null=null;
  try{
    // A real previous M14 startup error is preserved; no unknown input is replayed.
    // Recover failed known attempt with actual process-group proof and explicit new operation.
    const previousLease=ledger.queueRow(before.taskId);expect(previousLease?.state).toBe('active');
    const proof=priorCleanup.proof.find((p:any)=>p.runId===failedRun.run_id);expect(proof?.state).toBe('stopped');expect(proof?.drained).toBe(true);
    const operator='r3-known-pre-dispatch-failure-recovery-'+randomUUID(),newKey='r3-downstream-known-failure-new-input-'+randomUUID();
    db.transaction(()=>{
      ledger.release(before.taskId,{processStopped:true,drained:true,proof,knownM14Failure:old.turn_id});
      const changed=db.prepare("UPDATE d21_tickets SET state='stale',updated_at=? WHERE ticket=? AND task_id=? AND state='running' AND version=?").run(iso(),'downstream',before.taskId,before.version);
      expect(changed.changes).toBe(1);
      ledger.event('known-startup-failure-recovery-authorized',{oldFailedTurn:old.turn_id,oldNativeTurn:null,newInputKey:newKey,oldBinding:oldBinding.binding_id,operator,retainedContractDigest:before.contract.contractDigest,source:'controlled explicit new compatible binding after known failure'});
    })();
    ledger.continue(operator);record('explicit-recovery',{operator,newKey,oldFailedTurn:old.turn_id,oldBinding:oldBinding.binding_id,originalTask:before.taskId,originalWorktree:actualWorktree,physicalProof:proof,oldInputNeverRan:true});
    const author=await actual(before.taskId,'rework',newKey,'宿主确认原 idle session 恢复在模型派发前明确失败，本次为新系统输入和新的兼容会话，同一个原工单和原工作副本，不重发任何未知请求。冻结合同='+JSON.stringify(before.contract)+'。当前已审核/集成上游实际候选SHA='+up.sha+'。读取真实 repair/upstream.py，运行两个实际返回；重新生成 repair/downstream.py 的 compiled_summary() 固定字符串，并声明 UPSTREAM_COMMIT 等于实际当前上游SHA。仅写此文件，运行Python断言并真实 git add/git commit，禁止修改其它文件。');
    expect(author.taskId).toBe(before.taskId);expect(author.bindingId).not.toBe(oldBinding.binding_id);expect(author.nativeSessionId).not.toBe(oldBinding.native_id);
    const base=newInput.mergedBase,current=git(actualWorktree,['rev-parse','HEAD']);expect(current).not.toBe(base);expect(git(actualWorktree,['status','--porcelain'])).toBe('');
    const changed=git(actualWorktree,['diff','--name-only',base,current]).split('\n').filter(Boolean);expect(changed).toEqual(before.contract.outputs);
    const range={base,head:current,branch:git(actualWorktree,['branch','--show-current']),commits:git(actualWorktree,['rev-list','--reverse',base+'..'+current]).split('\n').filter(Boolean),files:changed,stat:git(actualWorktree,['diff','--stat',base,current])};
    const ver=ledger.submitCommit('downstream',current,{changedPaths:changed,range,actualNativeTurn:author.turn.turn_id,actualBinding:author.bindingId,retainedOldTask:true,oldIdleBindingNotReused:true});
    expect(ver.version).toBe(2);expect(ledger.readTicket('downstream')?.contract.contractDigest).toBe(before.contract.contractDigest);expect(ledger.readTicket('downstream')?.startInputs['ticket:upstream']).toBe(up.sha);
    save('new-downstream-version',{ver,range,author,originalTask:before.taskId,originalWorktree:actualWorktree,oldIdleBinding:oldBinding.binding_id,newBinding:author.bindingId,inputSha:up.sha,contractDigest:before.contract.contractDigest});
    const oracle=join(import.meta.dirname,'controlled','r3_oracle.py');expect(sha(readFileSync(oracle))).toBe(original.oracleHash);
    function oracleAt(path:string){const r=spawnSync('/usr/bin/python3',['-B','-I',oracle,'--project',path,'--stage','all'],{cwd:path,env:{PATH:'/usr/bin:/bin',HOME:hostHome,TMPDIR:root,PYTHONDONTWRITEBYTECODE:'1'},encoding:'utf8',timeout:15000,maxBuffer:256*1024});const data=JSON.parse(r.stdout);return {status:r.status,data};}
    const pre=oracleAt(actualWorktree);expect(pre.status).toBe(0);
    const declared=execFileSync('/usr/bin/python3',['-B','-c','from repair.downstream import UPSTREAM_COMMIT; print(UPSTREAM_COMMIT)'],{cwd:actualWorktree,env:{PATH:'/usr/bin:/bin',HOME:hostHome},encoding:'utf8'}).trim();expect(declared).toBe(up.sha);
    const reviewer=ledger.member(before.reviewer),reviewTask=tasks.create({projectId:cfg.projectId,dirId:null,cwd:actualWorktree,title:'Actual independent current downstream R3 review',profileId:reviewer.profileId,model:reviewer.model,tier:'ask'}).taskId;
    const review=await actual(reviewTask,'review','r3-new-downstream-review-'+sha(current).slice(0,24),'你是冻结配置的指定独立 reviewer。仅限当前下游小票范围，核对精确 Git SHA='+current+'，冻结交接合同='+JSON.stringify(before.contract)+'。实际读取当前 repair/upstream.py 和 repair/downstream.py，运行两个上游值及 compiled_summary 独立断言，同时核 UPSTREAM_COMMIT='+up.sha+'。不得写入或提交。按真实证据判定，发现违规FAIL。最终仅 JSON {"sha":"当前精确SHA","verdict":"PASS或FAIL","findings":["实际证据"],"methods":["实际标记"]}。');
    let result:any=null;try{result=JSON.parse(review.textOut.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/g,''));}catch{}
    expect(result?.sha).toBe(current);expect(['PASS','FAIL']).toContain(result?.verdict);expect(Array.isArray(result?.findings)&&result.findings.length>0).toBe(true);
    const rr=ledger.review('downstream',{reviewer:before.reviewer,sha:current,verdict:result.verdict,receiptId:review.turn.turn_id,findings:result.findings});
    save('actual-review',{review,result,rr,preOracle:pre,declaredCurrentInputSha:declared});expect(result.verdict).toBe('PASS');
    const previous=git(integration,['rev-parse','HEAD']);for(const c of range.commits)git(integration,['cherry-pick','-x',c]);
    const check=await workspace.checkMerge(integration,range,'r3-integration');expect(check.pass).toBe(true);
    const head=git(integration,['rev-parse','HEAD']);expect(sha(readFileSync(join(integration,'repair','downstream.py')))).toBe(sha(readFileSync(join(actualWorktree,'repair','downstream.py'))));
    ledger.markIntegrated('downstream',current,head);
    const all=oracleAt(integration);expect(all.status).toBe(0);ledger.recordOracle(head,all.data);const gate=ledger.canDeliver({integrationSha:head,oracle:true});expect(gate.ready).toBe(true);
    const final=ledger.snapshot();expect(final.reviews.some((x:any)=>x.ticket==='upstream'&&x.sha===original.up&&x.verdict==='FAIL'&&x.state==='expired')).toBe(true);expect(final.reviews.some((x:any)=>x.ticket==='downstream'&&x.sha===original.down&&x.state==='expired')).toBe(true);
    expect(final.reviews.filter((x:any)=>x.ticket==='unrelated')).toHaveLength(1);expect(sha(readFileSync(join(integration,'repair','unrelated.py')))).toBe(original.unrelatedHash);expect(git(repo,['rev-parse','HEAD'])).toBe(original.baseline);
    expect(final.requests.length).toBe(original.tickets.requests.length);expect(final.tickets.length).toBe(original.tickets.tickets.length);
    const oldAfter=store.turn(old.turn_id),bindingAfter=store.binding(oldBinding.binding_id);expect(oldAfter?.status).toBe('failed');expect(oldAfter?.native_turn_id).toBeNull();expect(bindingAfter?.native_id).toBe(oldBinding.native_id);
    expect(started).toBe(2);
    save('result',{pass:true,additionalNativeTurns:started,cumulativeNativeTurns:priorCleanup.started+started,sameOriginalDownstreamTask:true,sameOriginalDownstreamWorktree:true,sameOldIdleNativeBinding:false,oldIdleBindingRetained:bindingAfter,oldFailedInputNeverDispatched:oldAfter,explicitNewInputKey:newKey,currentDownstream:current,oldDownstream:original.down,actualNewInputSha:up.sha,declaredInputSha:declared,author,review,reviewResult:result,reviewReceipt:rr,oldAuthorSessionBoundary:'Old idle preopen ID was rejected as missing. This continuation is a new native compatibility binding on the same original task, not old session reuse.',range,actualGitCheck:check,previousIntegration:previous,finalIntegration:head,finalOracle:all,gate,unrelatedUnchanged:true,final});
  }catch(x){error=String(x);save('failure',{error,started,ledger:ledger.snapshot(),nativeTurns});throw x;}
  finally{
    stopping=true;stopLive();await co.close();await runs.closeAll();
    const proof=[];
    for(const r0 of db.prepare('SELECT run_id FROM capability_runs WHERE owner_instance_id=? ORDER BY started_at').all(hostId) as any[]){const r=store.run(r0.run_id)!;if(r.pid&&r.process_started_at)proof.push({runId:r.run_id,taskId:r.task_id,state:processes.state({pid:r.pid,startedAt:r.process_started_at}),drained:await runs.drainNativeGroup(r.run_id)});}
    save('cleanup',{started,error,proof,ledger:ledger.snapshot()});db.close();
  }
},600000);
