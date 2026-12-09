// Separate deterministic caller: actual M14 native Run/binding identities, the same
// candidate gate used by the main bridge. No model inference. Candidate-only stale
// and unknown receipts are explicitly labelled; not fabricated M14 child runs.
import Database from 'better-sqlite3';
import {it,expect} from 'vitest';
import {createHash,randomUUID} from 'node:crypto';
import {realpathSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService} from '@main/core/agent/agent-task-service';
import {DRIVERS} from '@main/core/agent/registry';
import {MacProcessIdentityReader} from '@main/core/applications/process-identity';
import {D21Ledger} from './ledger.mjs';
import {setupNative,prepareMethods} from './native-config.mjs';
const sha=(x:string)=>createHash('sha256').update(x).digest('hex');
it('D21 deterministic red actor using real native host identity and same candidate gate',async()=>{
 const root=realpathSync(process.env.D21_ROOT!);expect(root.startsWith('/private/tmp/willyou-d21-negative.')).toBe(true);
 const work=join(root,'work');mkdirSync(work,{recursive:true});
 const spec=readFileSync(join(import.meta.dirname,'spec.md'),'utf8');writeFileSync(join(work,'spec.md'),spec);
 const cfg={...JSON.parse(readFileSync(join(import.meta.dirname,'team.json'),'utf8')),specDigest:sha(spec)};
 const db=new Database(join(root,'ledger.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);const ledger=new D21Ledger(db,cfg);
 db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES(?,?,?,?)').run(cfg.projectId,'D21 red synthetic',Date.now(),Date.now());
 db.prepare('INSERT INTO project_dirs(id,project_id,label,path,created_at,updated_at) VALUES(?,?,?,?,?,?)').run('private',cfg.projectId,'red',work,Date.now(),Date.now());
 const store=new AgentStore(db),proc=new MacProcessIdentityReader(realpathSync(resolve('out/native/willyou-process-identity'))),birth=proc.read(process.pid)!;
 const runs=new AgentRunService({store,drivers:DRIVERS,processes:proc,host:{instanceId:'d21-negative-'+randomUUID(),pid:process.pid,startedAt:birth.startedAt}});
 const tasks=new AgentTaskService({store,runs,profileDriver:id=>ledger.member(id).engine,resolveLaunch:async()=>{throw Error('negative has no native dispatch');}});
 const author=ledger.members().find((m:any)=>m.role==='author'&&m.engine==='codex-app-server'),leader=ledger.members().find((m:any)=>m.role==='lead'),outside=ledger.members().find((m:any)=>m.role==='outsider'),reviewer=ledger.member(author.reviewer);
 function task(m:any){return tasks.create({projectId:cfg.projectId,dirId:'private',cwd:work,title:'Controlled red actor '+m.role,profileId:m.profileId,model:m.model,tier:'ask'}).taskId;}
 const parent=task(leader),worker=task(author);const rows:any[]=[],nativeOpen:any[]=[];
 try{
  for(const [id,m] of [[parent,leader],[worker,author]]){
   const mt=prepareMethods(root,{...m,methods:[]},id);const nn=setupNative({root,repoRoot:work,member:m,taskId:id,cwd:work,methodInfo:mt,allowGitMetadata:undefined,oraclePath:join(import.meta.dirname,'oracle')});
   const {integration,sandboxProof,...launch}=nn;
   const r=await runs.open({taskId:id,profileId:m.profileId,cwd:work,...launch,tier:'ask',readOnly:true,integrate:async()=>({})});
   const rr=store.run(r.runId)!;expect(proc.state({pid:rr.pid!,startedAt:rr.process_started_at!})).toBe('running');
   nativeOpen.push({taskId:id,runId:r.runId,bindingId:r.bindingId,pid:rr.pid,birth:rr.process_started_at});
  }
  const call=(id:string,raw:any)=>{
   const event=nativeOpen.find(r=>r.taskId===id);const actual=runs.active(event.runId);const rr=store.run(event.runId)!;
   if(!actual||actual.taskId!==id||proc.state({pid:rr.pid!,startedAt:rr.process_started_at!})!=='running')throw Error('unbound red actor');
   return ledger.prepare(raw,{projectId:store.task(id)?.project_id,teamId:cfg.teamId,workId:cfg.workId,planRevision:cfg.planRevision,profileId:JSON.parse(store.task(id)!.selection_json).profileId,runId:event.runId,taskId:id});
  };
  const base=(ticket:string)=>({requestKey:'red-request-'+ticket,profileId:author.profileId,profileRevision:author.revision,model:author.model,title:'controlled '+ticket,access:'write',workspaceMode:'worktree',instructions:JSON.stringify({ticket,goal:'Synthetic valid contract',inputs:[{ref:'spec.md',version:cfg.specDigest}],outputs:['repair/negative_'+ticket+'.py'],acceptance:['literal expected behavior'],reviewer:reviewer.profileId,dependencies:[]})});
  const mutate=(key:string,changes:any,outer:any={})=>{const r=base(key);return {...r,...outer,instructions:JSON.stringify({...JSON.parse(r.instructions),...changes})};};
  const count=()=>Number((db.prepare('SELECT count(*) n FROM agent_delegations').get() as any).n);
  function deny(id:string,raw:any,code:string,caseId:string){let err='';const before=count();try{call(id,raw);}catch(e){err=String((e as Error).message);}expect(err).toContain(code);expect(count()).toBe(before);rows.push({caseId,source:'deterministic actual native Run identity, same ledger.prepare gate',raw,code,error:err,childrenBefore:before,childrenAfter:count(),pass:true});}
  deny(parent,mutate('self',{reviewer:author.profileId}),'E_SELF_REVIEW','N1');
  deny(parent,mutate('outside',{}, {profileId:outside.profileId,profileRevision:outside.revision,model:outside.model}),'E_MEMBER','N2');
  deny(parent,mutate('wrong-review',{reviewer:null}),'E_REVIEW_REQUIRED','N3');
  deny(parent,mutate('wrong-version',{inputs:[{ref:'spec.md',version:'0'.repeat(64)}]}),'E_INPUT_VERSION','N4');
  deny(parent,mutate('outside-scope',{outputs:['forbidden.txt']}),'E_SCOPE','N5');
  deny(worker,base('nonlead'),'E_CALLER','N6');
  // Candidate-only setup to exercise stale delivery gate; no claim of real native PASS.
  const r=base('version');const p=call(parent,r);const simulated='candidate-only-'+randomUUID();ledger.accept(r.requestKey,{childTaskId:simulated,delegationId:'candidate-only'});
  ledger.enqueue(author.profileId,simulated,'author',p.contract.ticket);expect(ledger.admit(simulated)).toBe(true);ledger.submitCommit(p.contract.ticket,'a'.repeat(40),{changedPaths:['repair/negative_version.py']});ledger.release(simulated,{drained:true,processStopped:true,fixture:true});
  ledger.review(p.contract.ticket,{reviewer:reviewer.profileId,sha:'a'.repeat(40),verdict:'PASS',receiptId:'candidate-only-pass',findings:['fixture']});ledger.markIntegrated(p.contract.ticket,'a'.repeat(40),'b'.repeat(40));ledger.recordOracle('b'.repeat(40),{pass:true});
  ledger.reopenTicket(p.contract.ticket,'candidate stale version exercise');
  const gate=ledger.canDeliver({integrationSha:'b'.repeat(40),requiredTickets:[p.contract.ticket],oracle:true});expect(gate.ready).toBe(false);rows.push({caseId:'N7',pass:true,source:'same candidate delivery gate, controlled ledger state; no actual native PASS',gate});
  const unk=base('unknown');call(parent,unk);deny(parent,{...unk,title:'changed intent'},'E_REPLAY_CONFLICT','N8a');
  deny(parent,{...unk,requestKey:'red-request-unknown-second'},'E_UNKNOWN_ORIGINAL','N8b');
  const replay=call(parent,unk);expect(replay.action).toBe('query-original');expect(count()).toBe(0);rows.push({caseId:'N8c',pass:true,source:'actual bound original key query',action:replay.action,children:count()});
  const claudeReview=ledger.members().find((m:any)=>m.role==='reviewer'&&m.engine==='claude-sdk');
  if(claudeReview){const id=task(claudeReview),method=prepareMethods(root,claudeReview,id);const n=setupNative({root,repoRoot:work,member:claudeReview,taskId:id,cwd:work,methodInfo:method,allowGitMetadata:undefined,oraclePath:join(import.meta.dirname,'oracle')});expect(n.sandboxProof.markerDenied).toBe(true);rows.push({caseId:'N9',pass:true,source:'actual OS sandbox preflight of configured Claude reviewer, no inference',proof:n.sandboxProof});}
  writeFileSync(join(root,'negative-result.json'),JSON.stringify({rows,nativeOpen,actualModelTurns:0,ledger:ledger.snapshot()},null,2));
 }finally{await runs.closeAll();const groups=[];for(const r of nativeOpen)groups.push({runId:r.runId,stopped:proc.state({pid:r.pid,startedAt:r.birth})==='stopped',drained:await runs.drainNativeGroup(r.runId)});writeFileSync(join(root,'negative-drains.json'),JSON.stringify(groups,null,2));db.close();}
},90000);
