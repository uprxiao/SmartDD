import {randomUUID} from 'node:crypto';
import {mkdtempSync,mkdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import Database from 'better-sqlite3';
import {expect,it} from 'vitest';
import {runBundledMigrations} from '../../db/migrations';
import {AgentStore,sha256} from './agent-store';
import {AgentRunService,type OpenRunInput} from './agent-run-service';
import {CodexAppServerInstance} from './drivers/codex-app-server';
import type {DriverEvent} from './driver';
import {compileManagedContext,type ManagedContextCapability} from './managed-context';
import {observeManagedNativeLaunch} from './managed-launch';
import {FakeAppServer,FakeChild,until} from './test-doubles';
import {M14EvidenceAuthority} from '../bots/m14-evidence-authority';
import type {ActualBotActor} from '../bots/actor-service';
import type {ExecutionAttemptRow} from '../bots/attempt-service';

it('A027 Codex exact item/completed command belongs only to the original actual turn',async()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'protocol-case-')));
  const db=new Database(join(root,'private.sqlite'));
  const stateRoot=join(root,'state');mkdirSync(stateRoot);
  const executable=join(root,'synthetic-driver-identity');writeFileSync(executable,'catalog identity for a scripted test carrier\n',{mode:0o700});
  const child=new FakeChild(),threadId='private-source-thread';
  const events:DriverEvent[]=[];
  let turns=0;
  const server=new FakeAppServer(child,(m,peer)=>{
    if(m.method==='initialize')peer.reply(m.id,{userAgent:'controlled local Codex JSON-RPC fixture'});
    if(m.method==='config/read')peer.reply(m.id,{config:{developer_instructions:null}});
    if(m.method==='thread/start')peer.reply(m.id,{thread:{id:threadId},model:'fixture-model',reasoningEffort:'high'});
    if(m.method==='skills/list')peer.reply(m.id,{data:[]});
    if(m.method==='turn/start'){
      const id='native-original-turn-'+ ++turns;
      peer.notify('turn/started',{threadId,turn:{id}});
      peer.reply(m.id,{turn:{id}});
    }
  });
  const runtime=new CodexAppServerInstance(()=>child.asChild());
  runtime.on(e=>events.push(e));
  db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.exec("INSERT INTO projects(id,name,created_at,updated_at) VALUES('private','fixture',1,1)");
  const store=new AgentStore(db);
  const service=new AgentRunService({store,
    drivers:new Map([['codex-app-server',{id:'codex-app-server',command:'codex',create:()=>runtime}]]),
    processes:{read:pid=>({pid,startedAt:`fixture:${pid}`}),state:()=> 'running'},
    host:{instanceId:'only-test-host',pid:process.pid,startedAt:null},
  });
  const selected={driverId:'codex-app-server' as const,profileId:'fixture-profile',tier:'ask' as const,model:'fixture-model',effort:'high' as const};
  const taskId=store.createTask({projectId:'private',dirId:null,cwd:root,title:'Private JSON-RPC ownership',selection:selected});
  const base:OpenRunInput={taskId,driverId:selected.driverId,profileId:selected.profileId,model:selected.model,managedEffort:selected.effort,tier:'ask',cwd:root,stateRoot,
    env:{PATH:'/usr/bin:/bin'},compatibility:{extensions:true},executable:{path:executable,version:'0.169.0'}};
  const launch=observeManagedNativeLaunch(base);
  const capability:ManagedContextCapability={proofId:'synthetic',proofDigest:sha256('controlled JSON-RPC launch'),driverId:base.driverId,
    executableDigest:launch.executableDigest,version:base.executable.version,configurationDigest:launch.configurationDigest,channel:'developer-instructions',continuity:'native-persistent',
    staticProof:sha256('role'),manualCompressionProof:sha256('manual'),automaticCompressionProof:sha256('auto'),currentReadProof:sha256('read'),effectBoundaryProof:sha256('effect'),
    frozenRestoreProof:sha256('restore'),notification:{kind:'none'}};
  try{
    const run=await service.open({...base,managedContext:{spec:compileManagedContext({soul:'local fixture',scope:'scope',sop:'sop',common:'rules'}),capability,
      verifyEffectiveLaunch:()=>true}});
    const send=(method:string,params:Record<string,unknown>)=>server.notify(method,params);
    const openTurn=async(clientInputId:string)=>{
      const text='Controlled ' + clientInputId;
      const {turn}=store.acceptTurn({taskId,clientInputId,text,sourceKind:'system'});
      const native=await service.dispatch(run.runId,turn.turn_id,{clientInputId,text,model:selected.model,effort:selected.effort,tier:'ask'},async()=>true);
      return {id:turn.turn_id,nativeId:native!.nativeTurnId};
    };
    const old=await openTurn('old');
    send('turn/completed',{threadId,turn:{id:old.nativeId,status:'completed'}});
    await until(()=>store.turn(old.id)?.status==='completed');
    const current=await openTurn('current');
    expect(service.active(run.runId)?.turnId).toBe(current.id);
    const wireCommand=(id:string,exitCode:number,aggregatedOutput:string)=>({id,type:'commandExecution',status:exitCode===0?'completed':'failed',
      command:'/usr/bin/python3 -I -B check.py',cwd:root,exitCode,aggregatedOutput,durationMs:5,processId:id+':native-process',commandActions:[]});
    const oldItem=wireCommand('only-terminal-old',0,'controlled old successful check');
    const unknownItem=wireCommand('unowned-command',71,'unowned process failed');
    const currentItem=wireCommand('proper-current',0,'controlled current successful check');
    const emitItem=(turnId:string,item:ReturnType<typeof wireCommand>)=>send('item/completed',{threadId,turnId,item,completedAtMs:Date.now()});
    send('item/started',{threadId,turnId:current.nativeId,item:currentItem});
    emitItem(current.nativeId,currentItem);
    send('item/started',{threadId,turnId:old.nativeId,item:oldItem});
    emitItem(old.nativeId,oldItem);
    send('item/started',{threadId,turnId:'unowned-native-turn',item:unknownItem});
    emitItem('unowned-native-turn',unknownItem);
    send('item/completed',{threadId,item:wireCommand('missing-turn',0,'no native turn'),completedAtMs:Date.now()});
    send('item/completed',{turnId:current.nativeId,item:wireCommand('missing-thread',0,'no native thread'),completedAtMs:Date.now()});
    emitItem(old.nativeId,wireCommand(currentItem.id,17,'same native item id in a different turn'));
    await until(()=>events.some(e=>e.type==='item.completed'&&e.nativeItemId===currentItem.id&&e.nativeTurnId===old.nativeId));
    const get=(id:string,turnId:string)=>db.prepare("SELECT item_id,turn_id,revision FROM agent_items WHERE task_id=? AND turn_id=? AND type='command_execution' AND native_key LIKE ?").get(taskId,turnId,'%:'+id) as
      {item_id:string;turn_id:string;revision:number}|undefined;
    const M14=new M14EvidenceAuthority(store);
    const workRunId=randomUUID(),memberId=randomUUID(),memberRevisionId=randomUUID();
    const receipt=(row:ReturnType<typeof get>,turnId:string)=>{
      if(!row)return null;
      const actor={taskId,runId:run.runId,turnId,workRunId,memberId,memberRevisionId} as ActualBotActor;
      const attempt={agent_task_id:taskId,agent_run_id:run.runId,agent_turn_id:turnId,work_run_id:workRunId,member_id:memberId,member_revision_id:memberRevisionId,delegation_id:null} as ExecutionAttemptRow;
      try{return {ok:true,value:M14.commandObservation(actor,attempt,'m14-item:'+row.item_id)};}catch(error){return {ok:false,error:String(error)};}
    };
    const oldRow=get(oldItem.id,old.id),currentRow=get(currentItem.id,current.id);
    expect(oldRow?.turn_id).toBe(old.id);
    expect(currentRow).toMatchObject({turn_id:current.id,revision:2});
    expect(receipt(currentRow,current.id)).toMatchObject({ok:true,value:{source:{nativeTurnId:current.nativeId},reported:{exitCode:0}}});
    expect(receipt(oldRow,current.id)).toMatchObject({ok:false});
    expect(receipt(oldRow,old.id)).toMatchObject({ok:true,value:{source:{nativeTurnId:old.nativeId},reported:{exitCode:0}}});
    expect(receipt(get(currentItem.id,old.id),old.id)).toMatchObject({ok:true,value:{reported:{exitCode:17}}});
    expect(db.prepare("SELECT COUNT(*) FROM agent_items WHERE task_id=? AND type='command_execution'").pluck().get(taskId)).toBe(3);
  }finally{
    await service.closeAll();db.close();rmSync(root,{recursive:true,force:true});
  }
},12000);
