// D20-S3: same main fixture and native parent binding. No new work or delegation.
// Preserve the first run evidence, then explicitly resume the two accepted notifications
// and one fixture continuation input; ask only for the original delivery receipt.
import Database from 'better-sqlite3';
import {expect,it} from 'vitest';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,realpathSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService} from '@main/core/agent/agent-task-service';
import {DelegationService} from '@main/core/agent/delegation-service';
import {GitWorkspaces} from '@main/core/agent/git-workspaces';
import {DRIVERS} from '@main/core/agent/registry';
import {MacProcessIdentityReader} from '@main/core/applications/process-identity';
const delay=(m:number)=>new Promise(r=>setTimeout(r,m));
const hash=(s:Buffer)=>createHash('sha256').update(s).digest('hex');
const model='gpt-6.1-sol';
it('D20 same original parent reopens native binding and drains accepted notifications, reuses original delivery receipt',async()=>{
  const root=realpathSync(process.env.D20_ROOT!);
  if(!root.startsWith('/private/tmp/willyou-d20-live.')||!process.env.RJMODEL_API_KEY)throw Error('only exact prior private experiment root');
  const work=join(root,'work'),home=join(root,'homes'),out=join(root,'resume-evidence');mkdirSync(out); // refuse accidental duplicate run
  const key=process.env.RJMODEL_API_KEY,sensitive=[key,Buffer.from(key).toString('base64')];
  const scrub=(v:any):any=>typeof v==='string'?sensitive.reduce((s,k)=>s.split(k).join('[REDACTED]'),v):Array.isArray(v)?v.map(scrub):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([k])=>!['env','authorization','token','reasoning','thinking'].includes(k.toLowerCase())).map(([k,x])=>[k,scrub(x)])):v;
  const save=(file:string,obj:any)=>writeFileSync(join(out,file),JSON.stringify(scrub(obj),null,2)+'\n');
  const oldCalls=JSON.parse(readFileSync(join(root,'evidence','calls.json'),'utf8'));
  const oldResult=JSON.parse(readFileSync(join(root,'evidence','result.json'),'utf8'));
  const oracle=JSON.parse(readFileSync(join(root,'evidence','oracle-result.json'),'utf8'));
  const originalDelivery=oldCalls.find((x:any)=>x.name==='wy_close_delivery'&&x.accepted);
  expect(oldResult.delivery&&oracle.pass).toBeTruthy();expect(originalDelivery).toBeTruthy();
  for(const f of oracle.files)expect(hash(readFileSync(join(work,f.file)))).toBe(f.digest);
  const db=new Database(join(root,'ledger.sqlite'));db.pragma('foreign_keys=ON');
  const store=new AgentStore(db);const parentId=originalDelivery.taskId;
  const oldBinding=(db.prepare("SELECT * FROM agent_bindings WHERE task_id=? ORDER BY created_at").all(parentId) as any[]).at(-1);
  const counts=()=>({delegations:(db.prepare('SELECT count(*) AS n FROM agent_delegations').get() as any).n,receipts:(db.prepare('SELECT count(*) AS n FROM d20_receipts').get() as any).n,tasks:(db.prepare('SELECT count(*) AS n FROM agent_tasks').get() as any).n});
  const oldCounts=counts(),oldTurns=store.turns(parentId),oldQueue=store.queuedTurns(parentId).map(t=>t.turn_id),oldFinal=store.turn(originalDelivery.turnId);
  expect(oldCounts).toEqual({delegations:3,receipts:3,tasks:7});expect(oldQueue).toHaveLength(2);expect(oldFinal?.status).toBe('failed');
  const processes=new MacProcessIdentityReader(realpathSync(resolve('out/native/willyou-process-identity')));
  const birth=processes.read(process.pid);expect(birth).toBeTruthy();
  const oldRuns=(db.prepare('SELECT run_id,pid,process_started_at,state FROM capability_runs').all() as any[]);
  expect(oldRuns.every(r=>r.state==='stopped'||r.state==='failed')).toBe(true);
  expect(oldRuns.filter(r=>r.pid&&r.process_started_at).every(r=>processes.state({pid:r.pid,startedAt:r.process_started_at})==='stopped')).toBe(true);
  const hostId='d20-resume-'+randomUUID();
  expect(store.recoverOrphanRuns(hostId)).toHaveLength(0);
  const runs=new AgentRunService({store,drivers:DRIVERS,processes,host:{instanceId:hostId,pid:process.pid,startedAt:birth!.startedAt}});
  const native=realpathSync('/Users/liubu/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex'),version=execFileSync(native,['--version'],{encoding:'utf8'}).trim();
  const profiles=['lead','author-a','author-c','review-b','outsider'];const profile=(id:string)=>({profileId:id,driverId:'codex-app-server' as const,name:id,revision:'d20-r1',available:profiles.includes(id),trustedRead:true,models:[model]});
  const bind=new Map<string,string>(),calls:any[]=[],events:any[]=[],usage:any[]=[];
  let starts=0,stopping=false,failed:string|null=null;
  const server=createServer(async(req,res)=>{
    const send=(o:any)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(o));};
    try{
      const runId=[...bind].find(([,t])=>req.headers.authorization===`Bearer ${t}`)?.[0];if(!runId||req.method!=='POST')throw Error('private run required');
      const r=runs.active(runId),row=store.run(runId);
      if(!r||r.taskId!==parentId||!row?.pid||!row.process_started_at||processes.state({pid:row.pid,startedAt:row.process_started_at})!=='running')throw Error('actual owner missing');
      let text='';for await(const b of req){text+=b;if(text.length>256000)throw Error('oversized');}
      const {method,params}=JSON.parse(text),context={run:{runId,taskId:parentId},signal:new AbortController().signal} as any;
      if(method==='tools/list')return send({result:{tools:[...co.list(context).filter(t=>t.name==='wy_observe').map(t=>({name:t.name,description:t.description,inputSchema:t.inputSchema})),
        {name:'wy_status',description:'Query original current-version delivery status; read-only after restart.',inputSchema:{type:'object',properties:{},additionalProperties:false}},
        {name:'wy_close_delivery',description:'Return the already accepted original delivery receipt. No new dispatch and no new delivery.',inputSchema:{type:'object',properties:{summary:{type:'string'}},required:['summary'],additionalProperties:false}}]}});
      if(method!=='tools/call'||!r.turnId)throw Error('call requires active native turn');
      const call:any={name:params.name,args:params.arguments,runId,turnId:r.turnId,at:new Date().toISOString()};
      if(params.name==='wy_observe')call.result=await co.call(context,'wy_observe',params.arguments??{},context.signal);
      else if(params.name==='wy_status')call.result={status:'DELIVERED',oracle:true,contracts:oldResult.outputs.map((x:any)=>({output:x.file,member:x.author,state:x.state})),receipt:originalDelivery.result,originalAcceptedTurn:originalDelivery.turnId};
      else if(params.name==='wy_close_delivery')call.result={...originalDelivery.result,duplicate:true,originalAcceptedTurn:originalDelivery.turnId};
      else throw Error('No new tool dispatch in recovery');
      calls.push(call);save('calls.json',calls);send({result:call.result});
    }catch(e){send({error:String((e as Error).message)});}
  });
  await new Promise<void>((r,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',r)});
  const port=(server.address() as any).port;
  const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async({profileId})=>{
    expect(profileId).toBe('lead');const stateRoot=join(home,profileId),h=join(stateRoot,'home');expect(existsSync(stateRoot)).toBe(true);
    const env:any={HOME:h,CODEX_HOME:stateRoot,TMPDIR:join(h,'tmp')+'/',XDG_CONFIG_HOME:join(h,'config'),XDG_CACHE_HOME:join(h,'cache'),PATH:'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',OPENAI_API_KEY:key,DISABLE_AUTOUPDATER:'1',DISABLE_TELEMETRY:'1',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'};
    const extraArgs=['-c','model_provider="d20_research"','-c','model_providers.d20_research={name="D20",base_url="https://rjmodel.rjupc.com/v1",wire_api="responses",env_key="OPENAI_API_KEY",requires_openai_auth=false}','-c',`model="${model}"`,'-c','model_reasoning_effort="low"','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','analytics.enabled=false','-c','web_search="disabled"','--disable','plugins','--disable','apps','-c','features.multi_agent=false'];
    return {driverId:'codex-app-server',executable:{path:native,version},env,stateRoot,model,compatibility:{d20:profileId,model},extraArgs,integrate:async({runId})=>{
      const token=randomBytes(32).toString('hex');sensitive.push(token);bind.set(runId,token);
      return {extraArgs:['-c',`mcp_servers.d20={command="/Users/liubu/.local/bin/node",args=${JSON.stringify([join(import.meta.dirname,'mcp-stdio.mjs'),`http://127.0.0.1:${port}/rpc`,token])},default_tools_approval_mode="approve",startup_timeout_sec=10,required=true}`]};
    }};
  }});
  const co=new DelegationService({store,runs,tasks,git:new GitWorkspaces({store,home}),roots:()=>[work],profiles:()=>profiles.map(profile),profile,project:()=>({id:'d20-private-project',name:'D20 synthetic'}),maxChildren:4});
  const original=co.beforeDispatch.bind(co);co.beforeDispatch=async(id)=>!stopping&&id===parentId&&starts<3&&await original(id);
  const un=runs.onLive(({taskId,runId,event})=>{
    if(event.type==='turn.started'){starts++;events.push({event:'start',at:new Date().toISOString(),taskId,runId,nativeTurnId:event.nativeTurnId});}
    if(event.type==='turn.completed')events.push({event:'terminal',at:new Date().toISOString(),taskId,runId,nativeTurnId:event.nativeTurnId,status:event.status,error:event.error});
    if(event.type==='native'&&/tokenUsage/i.test(event.name))usage.push({taskId,runId,name:event.name,payload:event.payload});
    save('events.json',events);
  });
  const began=Date.now();
  let continued:any=null,pass=false;
  try{
    const before={status:tasks.status(parentId),queued:store.queuedTurns(parentId).map(t=>t.turn_id),counts:counts(),starts,originalBinding:{bindingId:oldBinding.binding_id,nativeId:oldBinding.native_id},oldFinalStatus:oldFinal?.status};save('before.json',before);
    tasks.kick(parentId);await delay(1200);expect(starts).toBe(0);expect(store.queuedTurns(parentId).map(t=>t.turn_id)).toEqual(oldQueue);expect(tasks.status(parentId)).toBe('stopped');
    // Explicit test operator continuation is only within this synthetic experiment.
    continued=await tasks.submit(parentId,{clientInputId:'d20-explicit-continue-after-main',text:'实验操作员明确继续本隔离工作：此前宿主已接受最终交付回执；仅核对原版本 SHA、原交付收据及结清剩余原通知。禁止新委派、重发旧失败轮次、重做产物；可调用 wy_status 读取，再用 wy_close_delivery 查询原收据，并正常结束。此为本次技研夹具操作，不是生产真人授权。',expectedSelectionRevision:tasks.snapshot(parentId).selectionRevision});
    for(let i=0;i<900;i++){
      const t=store.turn(continued.turnId);
      if(t?.status==='completed'&&oldQueue.every(q=>store.turn(q)?.status==='completed')&&store.queuedTurns(parentId).length===0){pass=true;break;}
      if(t&&['unknown','failed','interrupted'].includes(t.status)){failed='continuation terminal '+t.status;break;}
      await delay(200);
    }
    expect(pass).toBe(true);expect(starts).toBe(3);expect(counts()).toEqual(oldCounts);
    expect(calls.some(c=>c.name==='wy_close_delivery'&&c.result?.duplicate===true)).toBe(true);
    const newBinding=(db.prepare("SELECT * FROM agent_bindings WHERE task_id=? ORDER BY created_at").all(parentId) as any[]).at(-1);
    expect(newBinding.binding_id).toBe(oldBinding.binding_id);expect(newBinding.native_id).toBe(oldBinding.native_id);
    expect(store.turn(originalDelivery.turnId)?.status).toBe('failed'); // preserve first failure, never resend
  }catch(e){failed=String((e as Error).stack??e);throw e;}
  finally{
    stopping=true;un();await co.close();await runs.closeAll();
    const newRows=(db.prepare('SELECT run_id,pid,process_started_at,state FROM capability_runs').all() as any[]).filter(r=>!oldRuns.some(x=>x.run_id===r.run_id));
    const drains=[];for(const r of newRows)if(r.pid&&r.process_started_at){drains.push({runId:r.run_id,pid:r.pid,state:processes.state({pid:r.pid,startedAt:r.process_started_at}),drained:await runs.drainNativeGroup(r.run_id)});}
    save('result.json',{pass,failed,elapsedSeconds:(Date.now()-began)/1000,starts,oldCounts,countsAfter:counts(),originalBinding:{bindingId:oldBinding.binding_id,nativeId:oldBinding.native_id},originalDelivery:originalDelivery.result,originalFailedTurn:originalDelivery.turnId,oldQueue,oldTurns,newContinuation:continued,turnsAfter:store.turns(parentId),delegations:db.prepare('SELECT delegation_id,request_key,delivery_state FROM agent_delegations').all(),bindings:db.prepare('SELECT binding_id,task_id,native_id FROM agent_bindings WHERE task_id=?').all(parentId),drains});
    save('calls.json',calls);save('usage.json',usage);server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));db.close();
  }
},240000);
