import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync,renameSync,existsSync,lstatSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import Database from 'better-sqlite3';
import {acquireDatabaseAccess} from '../../db/database-access-gate';
import {MacProcessIdentityReader, type ProcessIdentity} from '../applications/process-identity';
import {AgentStore,sha256} from '../agent/agent-store';
const [mode,path]=process.argv.slice(2);
const q=JSON.parse(readFileSync(path,'utf8'));
const reader=new MacProcessIdentityReader(q.helper);
const put=(p:string,v:unknown)=>{writeFileSync(p+'.next',JSON.stringify(v,null,2));renameSync(p+'.next',p)};
const dbRows=(db:Database.Database)=>({
  runs:db.prepare("SELECT run_id,task_id,state,owner_instance_id,owner_pid,owner_started_at,pid,process_started_at,error_code FROM capability_runs ORDER BY run_id").all(),
  turns:db.prepare("SELECT turn_id,task_id,status,run_id,native_turn_id,started_at,error_code FROM agent_turns ORDER BY turn_id").all(),
  binding:db.prepare("SELECT binding_id,task_id,native_id,native_confirmed_at FROM agent_bindings ORDER BY binding_id").all(),
  works:db.prepare("SELECT id,state,current_revision_id FROM bot_works ORDER BY id").all(),
  migration:db.prepare("SELECT hash,created_at FROM __drizzle_migrations ORDER BY id").all(),
  dispatchEventCount:db.prepare("SELECT count(*) FROM agent_events WHERE (event_type LIKE 'turn.dispatch%' OR event_type IN ('turn.started','run.active'))").pluck().get()
});
async function main(){
  if(mode==='unrelated' || mode==='owned-resource'){
    const output=mode==='unrelated'?q.unrelatedHeartbeat:q.ownedHeartbeat;
    const ident=reader.read(process.pid);
    let heartbeat=0;
    const tick=()=>put(output,{pid:process.pid,identity:ident,heartbeat:++heartbeat,at:Date.now()});
    tick();const timer=setInterval(tick,50);
    // Bound the test helper even if its own parent disappears.
    const fallback=setTimeout(()=>process.exit(0),25000);
    process.once('SIGTERM',()=>{clearInterval(timer);clearTimeout(fallback);process.exit(0)});
    return;
  }
  if(mode==='old-owner'){
    const lease=await acquireDatabaseAccess(q.root,'shared',{timeoutMs:1500});
    lease.assertHeld();
    const db=new Database(q.db);db.pragma('foreign_keys=ON');
    let child:ReturnType<typeof spawn>|undefined;
    let childExit:Promise<unknown>|undefined;
    let heartbeatTimer:NodeJS.Timeout|undefined;
    let fallback:NodeJS.Timeout|undefined;
    let stopStarted=false;
    async function stop(){
      if(stopStarted)return;stopStarted=true;
      if(heartbeatTimer)clearInterval(heartbeatTimer);if(fallback)clearTimeout(fallback);
      let childResult:unknown;
      if(child&&child.exitCode===null&&child.signalCode===null){child.kill('SIGTERM');childResult=await childExit;}
      else if(childExit)childResult=await childExit;
      db.close();lease.release();put(q.oldClosed,{pid:process.pid,resource:child?.pid,resourceExit:childResult,dbClosed:true,leaseReleased:true});
    }
    process.once('SIGTERM',()=>{void stop().then(()=>process.exit(0),err=>{console.error(err);process.exit(1)})});
    fallback=setTimeout(()=>{void stop().then(()=>process.exit(0),err=>{console.error(err);process.exit(1)})},24000);
    try {
      const ident=reader.read(process.pid);assert.ok(ident,'actual kernel identity of own process unavailable');
      const store=new AgentStore(db);
      const bindingId=store.createBinding({task_id:q.taskId,driver_id:'codex-app-server',profile_id:q.profileId,continuation_hash:sha256('owned local unissued A063 binding'),state_root:q.stateRoot,cwd_identity:q.cwd});
      const runId=randomUUID();
      // This is the real M14 persistent *preparing* launch intent and actual
      // host epoch/birth. No native ID, no model, no process is passed off as
      // a native driver/active execution, and no original turn is dispatched.
      store.insertRun({runId,taskId:q.taskId,projectId:q.projectId,driverId:'codex-app-server',bindingId,generation:store.nextGeneration(bindingId),owner:{instanceId:q.oldEpoch,pid:ident.pid,startedAt:ident.startedAt},launchPlanHash:sha256('A063 own unissued local launch preparation')});
      child=spawn(process.execPath,[__filename,'owned-resource',path],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},stdio:'ignore'});
      childExit=new Promise(resolve=>{child!.once('error',e=>resolve({error:String(e)}));child!.once('close',(code,signal)=>resolve({code,signal}));});
      const until=Date.now()+5000;while(!existsSync(q.ownedHeartbeat)&&Date.now()<until)await delay(25);
      assert.ok(existsSync(q.ownedHeartbeat),'owned local helper did not start');
      const localChild=JSON.parse(readFileSync(q.ownedHeartbeat,'utf8'));
      assert.equal(localChild.pid,child.pid);assert.ok(localChild.identity);
      const group=reader.ownedGroup(ident);
      put(q.oldReady,{identity:ident,localChild:localChild.identity,group,runId,bindingId,rows:dbRows(db),dbInode:lstatSync(q.db).ino,gateInode:lstatSync(q.root+'/.database-access.sqlite').ino});
      let tick=0;heartbeatTimer=setInterval(()=>{lease.assertHeld();put(q.oldHeartbeat,{identity:ident,tick:++tick,runState:store.run(runId)?.state})},100);
    }catch(err){await stop();throw err}
    return;
  }
  if(mode==='candidate-denied'){
    const old=JSON.parse(readFileSync(q.oldReady,'utf8'));
    let denied='';
    try{const lease=await acquireDatabaseAccess(q.root,'maintenance',{timeoutMs:250});lease.release();}
    catch(err){denied=String(err)}
    const db=new Database(q.db,{readonly:true,fileMustExist:true});
    try{put(q.deniedResult,{pid:process.pid,identity:reader.read(process.pid),denied,oldLiveness:reader.state(old.identity),oldGroup:reader.ownedGroup(old.identity),rows:dbRows(db),dbInode:lstatSync(q.db).ino,gateInode:lstatSync(q.root+'/.database-access.sqlite').ino});}
    finally{db.close()}
    assert.match(denied,/仍有宿主使用数据库/);
    return;
  }
  if(mode==='candidate-new'){
    const old=JSON.parse(readFileSync(q.oldReady,'utf8'));
    const maintenance=await acquireDatabaseAccess(q.root,'maintenance',{timeoutMs:1600});maintenance.assertHeld();
    const actualOld=reader.state(old.identity),actualGroup=reader.ownedGroup(old.identity),actualChild=reader.state(old.localChild);
    const db=new Database(q.db);db.pragma('foreign_keys=ON');
    let data:any={pid:process.pid,identity:reader.read(process.pid),maintenanceAcquired:true,priorOwner:actualOld,priorGroup:actualGroup,priorOwnedResource:actualChild,before:dbRows(db),dbInode:lstatSync(q.db).ino,gateInode:lstatSync(q.root+'/.database-access.sqlite').ino};
    try{
      if(actualOld==='stopped'&&actualChild==='stopped'&&actualGroup?.state==='stopped'){
        const store=new AgentStore(db);
        const recovered=store.recoverOrphanRuns(q.newEpoch);
        const repeated=store.recoverOrphanRuns(q.newEpoch);
        const duplicate=store.acceptTurn({taskId:q.taskId,clientInputId:q.inputKey,text:q.inputBody,sourceKind:'user'});
        data={...data,recovered,repeated,duplicate:{isDuplicate:duplicate.duplicate,turnId:duplicate.turn.turn_id,status:duplicate.turn.status},after:dbRows(db),recoveryBlocked:false};
      }else{
        // Incomplete kernel identity must not be promoted into a proven safe
        // old owner: keep original rows, even if SQLite gate is now available.
        data={...data,recoveryBlocked:true,after:dbRows(db)};
      }
    }finally{db.close();maintenance.release()}
    const shared=await acquireDatabaseAccess(q.root,'shared',{timeoutMs:1000});shared.assertHeld();shared.release();
    put(q.newResult,{...data,normalSharedAfterMaintenance:true});return;
  }
  throw Error('Unexpected owned test mode');
}
void main().catch(err=>{console.error(err);process.exitCode=1});
