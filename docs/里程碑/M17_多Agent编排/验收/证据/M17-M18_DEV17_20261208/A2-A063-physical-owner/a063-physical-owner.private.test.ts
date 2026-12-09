import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { join,resolve } from 'node:path';
import { existsSync,mkdirSync,readFileSync,writeFileSync,realpathSync,lstatSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import Database from 'better-sqlite3';
import { expect,it } from 'vitest';
import { runBundledMigrations } from '../../db/migrations';
import { MacProcessIdentityReader } from '../applications/process-identity';
import { AgentStore } from '../agent/agent-store';
import { BotConfigurationService } from './configuration-service';
import { BotTeamService } from './team-service';
import { BotWorkService } from './work-service';

it('A063 physical independent old host holds original SQLite gate, candidate cannot maintain or settle it until exact owned group is safely stopped, another own process survives',async()=>{
  const D=realpathSync(process.env.WY_A063_ROOT!),E=join(D,'evidence'),root=join(D,'own-userData'),cwd=join(root,'project'),dbPath=join(root,'smartdd.db'),stateRoot=join(root,'local-state');
  mkdirSync(root);mkdirSync(cwd);mkdirSync(stateRoot);
  const require=createRequire(import.meta.url),esbuild=createRequire(require.resolve('vite/package.json'))('esbuild'),runtime=require('electron');
  const bundle=resolve('a063-private-generated/worker.cjs');
  esbuild.buildSync({entryPoints:[resolve('src/main/core/bots/a063-physical-owner.private.worker.ts')],bundle:true,platform:'node',format:'cjs',outfile:bundle,alias:{'@shared':resolve('src/shared')},external:['better-sqlite3','electron']});
  const q:any={root,db:dbPath,cwd,stateRoot,helper:join(E,'willyou-process-identity'),projectId:'a063-project',profileId:'a063-unused-reference',oldEpoch:randomUUID(),newEpoch:randomUUID(),inputKey:'A063-original-never-issued',inputBody:'普通测试原键，未发行，不允许自动重发。',oldReady:join(E,'old-ready.json'),oldHeartbeat:join(E,'old-heartbeat.json'),oldClosed:join(E,'old-closed.json'),ownedHeartbeat:join(E,'owned-resource-heartbeat.json'),unrelatedHeartbeat:join(E,'unrelated-heartbeat.json'),deniedResult:join(E,'denied.json'),newResult:join(E,'new-owner.json')};
  const children:{child:ReturnType<typeof spawn>;completion:Promise<any>}[]=[],commands:any[]=[],observation:any={};
  const json=(p:string)=>JSON.parse(readFileSync(p,'utf8'));
  const put=(p:string,v:unknown)=>writeFileSync(p,JSON.stringify(v,null,2));
  const reader=new MacProcessIdentityReader(q.helper);
  const argument=join(E,'input.json');
  function launch(mode:string){
    const args=[bundle,mode,argument];const child=spawn(runtime,args,{detached:true,env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},stdio:['ignore','pipe','pipe']});
    let stdout='',stderr='';child.stdout!.on('data',b=>stdout+=b);child.stderr!.on('data',b=>stderr+=b);
    const completion=new Promise<any>(done=>{child.once('error',err=>done({error:String(err)}));child.once('close',(code,signal)=>done({code,signal}));}).then(v=>{commands.push({mode,pid:child.pid,command:[runtime,...args],...v,stdout,stderr});put(join(E,'commands.json'),commands);return v});
    const handle={child,completion};children.push(handle);return handle;
  }
  async function ready(path:string,child:ReturnType<typeof spawn>){
    const until=Date.now()+6000;while(!existsSync(path)&&child.exitCode===null&&Date.now()<until)await delay(25);
    expect(existsSync(path)).toBe(true);return json(path);
  }
  let db=new Database(dbPath);
  try{
    db.pragma('foreign_keys=ON');db.pragma('journal_mode=WAL');runBundledMigrations(db);
    db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('a063-project','Own local test project',1,2); INSERT INTO ai_profiles(id,name,runner,created_at,updated_at) VALUES('a063-unused-reference','Unused configuration ref', 'codex',1,2);");
    db.prepare('INSERT INTO project_dirs(id,project_id,path,created_at,updated_at) VALUES(?,?,?,?,?)').run('a063-dir',q.projectId,cwd,1,2);
    // Real M17 Work existing in this physical DB, still a draft; no accepted
    // bot actor/native authorization is fabricated for the process-gate proof.
    const works=new BotWorkService(db,join(root,'work-content')),bots=new BotConfigurationService(db,join(root,'config-content'),{now:()=>1796652000000}),teams=new BotTeamService(bots,()=>1796652000000,undefined,works.clock);
    const t=bots.createTemplate({config:{name:'A063 local draft role',description:'No native used',avatar:{kind:'initials',color:'#cccccc'},workTypeIds:[],roleKeys:['lead'],model:{kind:'profile',profileId:q.profileId,model:'not-used',effort:'high'},skills:[],soul:'本地普通测试',scope:'仅本轮私有根',sop:'不执行模型'}});
    const slot=randomUUID(),team=teams.createTeam({projectId:q.projectId,name:'A063 own team',source:{kind:'custom',slots:[{slotId:slot,templateId:t.id,templateRevisionId:t.revision.id}],leadSlotId:slot}});
    q.work=works.createDraft({projectId:q.projectId,teamId:team.id,origin:{kind:'group',groupId:team.groupId},clientRequestId:'a063-original-work',directoryId:'a063-dir',requirement:{title:'Stable independent draft',markdown:'实际私有原Work不参与任何未准入派发。',workTypeId:null,attachments:[]}}).id;
    const store=new AgentStore(db);
    q.taskId=store.createTask({projectId:q.projectId,dirId:'a063-dir',cwd,title:'Own ordinary test task',selection:{driverId:'codex-app-server',profileId:q.profileId,tier:'ask'}});
    const original=store.acceptTurn({taskId:q.taskId,clientInputId:q.inputKey,text:q.inputBody,sourceKind:'user'});
    expect(original.turn.status).toBe('accepted');q.turnId=original.turn.turn_id;put(argument,q);
    const initialInode=lstatSync(dbPath).ino;db.close();
    const independent=launch('unrelated'),outside=await ready(q.unrelatedHeartbeat,independent.child);
    expect(outside.pid).toBe(independent.child.pid);expect(outside.identity).toBeTruthy();
    const old=launch('old-owner'),r=await ready(q.oldReady,old.child);expect(r.identity.pid).toBe(old.child.pid);
    const initialOldState=reader.state(r.identity),initialResourceState=reader.state(r.localChild),initialGroup=reader.ownedGroup(r.identity);
    const initialUnrelated=reader.state(outside.identity),otherGroup=reader.ownedGroup(outside.identity);
    observation.initial={...r,initialOldState,initialResourceState,initialGroup,initialUnrelated,otherGroup};
    // Keep the gate/liveness evidence even if native observation below proves
    // unsupported; the candidate may never finalize an unproved owner.
    expect(r.rows.runs).toHaveLength(1);expect(r.rows.runs[0]).toMatchObject({run_id:r.runId,task_id:q.taskId,state:'preparing',owner_instance_id:q.oldEpoch,owner_pid:r.identity.pid,owner_started_at:r.identity.startedAt,pid:null});
    expect(r.rows.turns).toEqual([expect.objectContaining({turn_id:q.turnId,status:'accepted',run_id:null,native_turn_id:null,started_at:null})]);
    expect(r.rows.binding).toEqual([expect.objectContaining({binding_id:r.bindingId,native_id:null,native_confirmed_at:null})]);
    expect(r.rows.works).toEqual([expect.objectContaining({id:q.work,state:'draft'})]);
    expect(r.rows.dispatchEventCount).toBe(0);
    const candidate=launch('candidate-denied'),failed=await candidate.completion;
    expect(failed).toEqual({code:0,signal:null});const d=json(q.deniedResult);
    observation.denied=d;
    expect(d.pid).toBe(candidate.child.pid);expect(d.pid).not.toBe(r.identity.pid);
    expect(d.denied).toContain('仍有宿主使用数据库');
    expect(d.rows).toEqual(r.rows);expect(d.dbInode).toBe(initialInode);expect(d.gateInode).toBe(r.gateInode);
    const latest=await ready(q.oldHeartbeat,old.child);expect(latest.runState).toBe('preparing');
    expect(childLive(old.child)).toBe(true);
    // Precisely this owned handle only. The old host itself closes its real
    // SQLite/shared lease and its own named helper, never a system-wide signal.
    const outsideBefore=json(q.unrelatedHeartbeat).heartbeat;
    expect(old.child.kill('SIGTERM')).toBe(true);const oldEnded=await old.completion;
    expect(oldEnded).toEqual({code:0,signal:null});const oldClosed=json(q.oldClosed);
    expect(oldClosed).toMatchObject({pid:r.identity.pid,resource:r.localChild.pid,resourceExit:{code:0,signal:null},dbClosed:true,leaseReleased:true});
    const oldAfter=reader.state(r.identity),resourceAfter=reader.state(r.localChild),groupAfter=reader.ownedGroup(r.identity);
    observation.afterStop={oldAfter,resourceAfter,groupAfter,oldClosed};
    const newHost=launch('candidate-new'),reopened=await newHost.completion;
    expect(reopened).toEqual({code:0,signal:null});const n=json(q.newResult);observation.newOwner=n;
    expect(n.pid).toBe(newHost.child.pid);expect(n.maintenanceAcquired).toBe(true);expect(n.normalSharedAfterMaintenance).toBe(true);
    expect(n.before).toEqual(r.rows);expect(n.dbInode).toBe(initialInode);expect(n.gateInode).toBe(r.gateInode);
    const until=Date.now()+2000;let beyond=json(q.unrelatedHeartbeat);
    while(beyond.heartbeat<=outsideBefore&&Date.now()<until){await delay(50);beyond=json(q.unrelatedHeartbeat)}
    const outsideAfter=reader.state(outside.identity),outsideGroupAfter=reader.ownedGroup(outside.identity);
    observation.unrelatedSurvived={outsideBefore,after:beyond,outsideAfter,outsideGroupAfter,ownChildStillLive:childLive(independent.child)};
    expect(beyond.pid).toBe(outside.pid);expect(beyond.heartbeat).toBeGreaterThan(outsideBefore);expect(childLive(independent.child)).toBe(true);
    // Require actual native liveness and actual group proof, not PID-only or
    // simulated termination. Any unknown must leave recoveryBlocked true.
    expect([initialOldState,initialResourceState,initialUnrelated]).toEqual(['running','running','running']);
    expect(initialGroup?.state).toBe('running');expect(initialGroup?.processes.map(x=>x.pid).sort()).toEqual([r.identity.pid,r.localChild.pid].sort());
    expect(otherGroup?.state).toBe('running');expect(otherGroup?.processes.some(x=>x.pid===outside.identity.pid)).toBe(true);
    expect(d.oldLiveness).toBe('running');expect(d.oldGroup?.state).toBe('running');
    expect([oldAfter,resourceAfter]).toEqual(['stopped','stopped']);expect(groupAfter).toEqual({state:'stopped',processes:[]});
    expect(outsideAfter).toBe('running');expect(outsideGroupAfter?.state).toBe('running');
    expect(n.recoveryBlocked).toBe(false);
    expect(n.recovered).toEqual([expect.objectContaining({runId:r.runId,taskId:q.taskId,pid:null,processStartedAt:null})]);expect(n.repeated).toEqual([]);
    expect(n.duplicate).toEqual({isDuplicate:true,turnId:q.turnId,status:'accepted'});
    expect(n.after.runs).toHaveLength(1);expect(n.after.runs[0]).toMatchObject({run_id:r.runId,state:'orphaned',owner_instance_id:q.oldEpoch,error_code:'HOST_RESTARTED',pid:null});
    expect(n.after.turns).toEqual(r.rows.turns);expect(n.after.works).toEqual(r.rows.works);expect(n.after.binding).toEqual(r.rows.binding);expect(n.after.migration).toEqual(r.rows.migration);expect(n.after.dispatchEventCount).toBe(0);
    observation.pass=true;
  }finally{
    if(db.open)db.close();
    // Clean only exact owned handles (unrelated child after survival evidence).
    for(const h of children){if(childLive(h.child)){h.child.kill('SIGTERM');}await h.completion;}
    put(join(E,'observations.json'),observation);
  }
  function childLive(child:ReturnType<typeof spawn>){return child.exitCode===null&&child.signalCode===null}
},35000);
