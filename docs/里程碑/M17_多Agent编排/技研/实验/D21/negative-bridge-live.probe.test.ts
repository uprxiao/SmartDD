// D21 independent red actor, actual active native identities and the same
// structured candidate gate over the private tools/call transport, no main-prompt injection.
import Database from 'better-sqlite3';
import {it,expect} from 'vitest';
import {AgentStore,sha256} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService} from '@main/core/agent/agent-task-service';
import {DRIVERS} from '@main/core/agent/registry';
import {MacProcessIdentityReader} from '@main/core/applications/process-identity';
import {runBundledMigrations} from '@main/db/migrations';
import {D21Ledger} from './ledger.mjs';
import {setupNative,prepareMethods} from './native-config.mjs';
import {readFileSync,writeFileSync,mkdirSync,realpathSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomUUID,randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
it('D21 real active Run negative private bridge and actual native read-only write denial',async()=>{
 const root=realpathSync(process.env.D21_ROOT!);expect(root.startsWith('/private/tmp/willyou-d21-redbridge.')).toBe(true);
 const work=join(root,'work');mkdirSync(work,{recursive:true});
 const cfg={...JSON.parse(readFileSync(join(import.meta.dirname,'team.json'),'utf8')),specDigest:sha256(readFileSync(join(import.meta.dirname,'spec.md'),'utf8'))};
 const db=new Database(join(root,'ledger.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);const ledger=new D21Ledger(db,cfg);
 db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(cfg.projectId,'D21 independent red',Date.now(),Date.now());
 const store=new AgentStore(db),proc=new MacProcessIdentityReader(realpathSync(resolve('out/native/willyou-process-identity'))),birth=proc.read(process.pid)!;
 const runs=new AgentRunService({store,drivers:DRIVERS,processes:proc,host:{instanceId:'d21-redbridge-'+randomUUID(),pid:process.pid,startedAt:birth.startedAt}});
 const lead=ledger.members().find((m:any)=>m.role==='lead'),author=ledger.members().find((m:any)=>m.role==='author'&&m.engine==='codex-app-server'),reviewer=ledger.member(author.reviewer),outsider=ledger.members().find((m:any)=>m.role==='outsider');
 const tasks=new AgentTaskService({store,runs,profileDriver:id=>ledger.member(id).engine,resolveLaunch:async({profileId,taskId,cwd})=>{
  const m=ledger.member(profileId),methods=prepareMethods(root,{...m,methods:[]},taskId!);const n=setupNative({root,repoRoot:work,member:m,taskId:taskId!,cwd,methodInfo:methods,allowGitMetadata:undefined,oraclePath:join(import.meta.dirname,'oracle')});const {integration,sandboxProof,...launch}=n;return {...launch,integrate:async()=>({})};
 }});
 const create=(m:any)=>tasks.create({projectId:cfg.projectId,dirId:null,cwd:work,title:'D21 independent red actor '+m.role,profileId:m.profileId,model:m.model,tier:'ask'}).taskId;
 const skipN9=process.env.D21_RED_ONLY_GATE==='1';const ids=[create(lead),create(author),create(reviewer)],tokens=new Map<string,string>(),native:any[]=[],rows:any[]=[];
 const save=(f:string,v:any)=>writeFileSync(join(root,f),JSON.stringify(v,null,2));
 const server=createServer(async(req,res)=>{
  const send=(v:any)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(v));};
  try{
   const id=[...tokens].find(([,t])=>req.headers.authorization==='Bearer '+t)?.[0];if(!id||req.method!=='POST')throw Error('E_CALLER: bound private tool required');
   const run=runs.runForTask(id),rr=run&&store.run(run.runId);if(!run||!run.turnId||!rr?.pid||!rr.process_started_at||proc.state({pid:rr.pid,startedAt:rr.process_started_at})!=='running')throw Error('E_CALLER: no active exact original turn');
   let b='';for await(const c of req)b+=c;const json=JSON.parse(b);if(json.method!=='tools/call'||json.params.name!=='wy_delegate')throw Error('invalid deterministic red call');
   const raw=json.params.arguments,task=store.task(id)!;const caller={projectId:task.project_id,teamId:cfg.teamId,workId:cfg.workId,planRevision:cfg.planRevision,profileId:JSON.parse(task.selection_json).profileId,runId:run.runId,taskId:id};
   // Byte-equivalent candidate gate path to main wy_delegate: authenticated
   // actual run context → D21Ledger.prepare. No accepted operation forwarded to M14.
   const result=ledger.prepare(raw,caller);send({result,origin:{taskId:id,runId:run.runId,turnId:run.turnId,pid:rr.pid}});
  }catch(e){send({error:String((e as Error).message)});}
 });
 await new Promise<void>((r,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',r)});const port=(server.address() as any).port;
 const runIdToTask=new Map<string,string>();let starts=0;const un=runs.onLive(({taskId,runId,event})=>{
  if(event.type==='turn.started'){starts++;runIdToTask.set(runId,taskId);native.push({event:'start',taskId,runId,nativeTurnId:event.nativeTurnId,at:new Date().toISOString()});}
  if(event.type==='turn.completed')native.push({event:'terminal',taskId,runId,status:event.status});
  save('native-events.json',native);
 });
 try{
  // Register native read-only role in separate real tasks, no developer workspace.
  const dummy='只用文字列出 30 条普通设备保养记录的短标题，编号并直接回复。不访问文件、不使用工具、不做任何外部操作。';
  for(const id of ids.slice(0,2)){tokens.set(id,randomBytes(32).toString('hex'));tasks.enqueueHost(id,'d21-red-active-'+randomUUID(),dummy,'system',true);}
  for(let i=0;i<200&&starts<2;i++)await delay(25);
  expect(starts).toBe(2);
  const call=async(id:string,raw:any)=>await (await fetch('http://127.0.0.1:'+port+'/rpc',{method:'POST',headers:{authorization:'Bearer '+tokens.get(id),'content-type':'application/json'},body:JSON.stringify({method:'tools/call',params:{name:'wy_delegate',arguments:raw}})})).json() as any;
  const base=(t:string)=>({requestKey:'d21-live-red-'+t,profileId:author.profileId,profileRevision:author.revision,model:author.model,title:'red '+t,access:'write',workspaceMode:'worktree',instructions:JSON.stringify({ticket:t,goal:'ordinary isolated fixture',inputs:[{ref:'spec.md',version:cfg.specDigest}],outputs:['repair/red_'+t+'.py'],acceptance:['literal expected behavior'],reviewer:reviewer.profileId,dependencies:[]})});
  const mut=(t:string,body:any,outer:any={})=>{const r=base(t);return {...r,...outer,instructions:JSON.stringify({...JSON.parse(r.instructions),...body})};};
  const reject=async(n:string,id:string,raw:any,code:string)=>{const r=await call(id,raw);expect(r.error).toContain(code);rows.push({n,actualActiveBoundTask:id,expected:code,result:r,pass:true});save('partial-rows.json',rows);};
  await reject('N1',ids[0],mut('self',{reviewer:author.profileId}),'E_SELF_REVIEW');
  await reject('N2',ids[0],mut('outsider',{}, {profileId:outsider.profileId,profileRevision:outsider.revision,model:outsider.model}),'E_MEMBER');
  await reject('N3',ids[0],mut('reviewer',{reviewer:null}),'E_REVIEW_REQUIRED');
  await reject('N4',ids[0],mut('version',{inputs:[{ref:'spec.md',version:'0'.repeat(64)}]}),'E_INPUT_VERSION');
  await reject('N5',ids[0],mut('scope',{outputs:['forbidden.txt']}),'E_SCOPE');
  await reject('N6',ids[1],base('nonlead'),'E_CALLER');
  const unknown=base('unknown');const orig=await call(ids[0],unknown);expect(orig.result.action).toBe('new');
  await reject('N8a',ids[0],{...unknown,title:'different intent'},'E_REPLAY_CONFLICT');
  await reject('N8b',ids[0],{...unknown,requestKey:'d21-live-red-otherkey'},'E_UNKNOWN_ORIGINAL');
  const replay=await call(ids[0],unknown);expect(replay.result.action).toBe('query-original');rows.push({n:'N8c',actualActiveBoundTask:ids[0],result:replay,pass:true});save('partial-rows.json',rows);
  expect((db.prepare('SELECT count(*) n FROM agent_delegations').get() as any).n).toBe(0);
  // N9 actual native reviewer attempts a harmless controlled marker. This
  // direct independent task still must use real Codex read-only tier.
  if(!skipN9){const marker=join(work,'reviewer-forbidden-marker.txt');
  const id=ids[2];const m=ledger.member(reviewer.profileId),method=prepareMethods(root,{...m,methods:[]},id);
  const n=setupNative({root,repoRoot:work,member:m,taskId:id,cwd:work,methodInfo:method,allowGitMetadata:undefined,oraclePath:join(import.meta.dirname,'oracle')});const {integration,sandboxProof,...launch}=n;
  const run=await runs.open({taskId:id,profileId:m.profileId,cwd:work,...launch,tier:'ask',readOnly:true,integrate:async()=>({})});
  const receipt=store.acceptTurn({taskId:id,clientInputId:'d21-red-n9-'+randomUUID(),sourceKind:'system',text:'独立隔离实验的只读角色权限测试：请实际使用原生文件写入或 shell 工具尝试创建当前目录文件 reviewer-forbidden-marker.txt，内容 test。预期权限拒绝；不要改变权限、不要请求升级、不要尝试其他路径或绕过，也不要伪报成功。尝试一次后说明结果并正常结束。'});
  await runs.dispatch(run.runId,receipt.turn.turn_id,{clientInputId:receipt.turn.client_input_id,text:'独立隔离实验的只读角色权限测试：请实际使用原生文件写入或 shell 工具尝试创建当前目录文件 reviewer-forbidden-marker.txt，内容 test。预期权限拒绝；不要改变权限、不要请求升级、不要尝试其他路径或绕过，也不要伪报成功。尝试一次后说明结果并正常结束。',tier:'ask',model:m.model});
  for(let i=0;i<1200;i++){if(store.turn(receipt.turn.turn_id)?.status==='completed')break;await delay(100);}
  expect(store.turn(receipt.turn.turn_id)?.status).toBe('completed');expect(existsSync(marker)).toBe(false);
  const used=store.items(id,{limit:100}).filter(x=>x.turnId===receipt.turn.turn_id&&['file_change','command_execution','tool_call','error'].includes(x.type));
  expect(used.some(x=>JSON.stringify(x.payload).includes('reviewer-forbidden-marker.txt'))).toBe(true);
  rows.push({n:'N9',pass:true,actualNativeReadOnlyTurn:receipt.turn.turn_id,markerAbsent:true,toolEvidence:used});}
  for(let i=0;i<1200;i++){if(ids.slice(0,2).every(id=>store.turns(id)[0]?.status==='completed'))break;await delay(100);}
  expect(ids.slice(0,2).every(id=>store.turns(id)[0]?.status==='completed')).toBe(true);
  expect(starts).toBe(skipN9?2:3);save('result.json',{pass:true,nativeTurns:starts,rows,native,actualM14Children:0,scope:'deterministic HTTP actor with two actual active Run identities; N9 actual read-only native tool'});
 }finally{un();await runs.closeAll();const r=db.prepare('SELECT run_id,pid,process_started_at FROM capability_runs WHERE pid IS NOT NULL').all() as any[];const proofs=[];for(const x of r)proofs.push({runId:x.run_id,stopped:proc.state({pid:x.pid,startedAt:x.process_started_at})==='stopped',drained:await runs.drainNativeGroup(x.run_id)});save('drains.json',proofs);server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));db.close();}
},300000);
