import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {join,dirname} from 'node:path';
import Database from 'better-sqlite3';
import {expect,it} from 'vitest';
import {AgentStore} from '../agent/agent-store';
import {DirectoryQueue} from '../agent/directory-queue';
import {BotWorkService} from './work-service';
import {BotConfigurationService} from './configuration-service';
import {BotTeamService} from './team-service';
import {BotActorService} from './actor-service';
import {BotPlanService} from './plan-service';
import {BotContentStore} from './content-store';
import {BotArtifactRepository} from './artifact-repository';
import {BotAttemptService} from './attempt-service';
import {BotEvidenceService} from './evidence-service';
import {BotQualityService} from './quality-service';
import {BotAdmissionService} from './admission-service';
import {BotBudgetService} from './budget-service';
import {M14ManagedTurnBudget} from './m14-budget-authority';
import {M14AttemptLifecycleAuthority} from './m14-attempt-lifecycle-authority';
import {M14ResultAuthority} from './m14-result-authority';
import {M14TerminalResultConsumerAuthority} from './m14-terminal-result-consumer';
import {BotResultService} from './result-service';
const sha=(x:Buffer)=>createHash('sha256').update(x).digest('hex');
it('M17-A105 post-close independently reopens exact physical database and raw files read-only, verifies original consumer and rejects mislabelled result revision',()=>{
 const ev=realpathSync(process.env.DEV35_B_EVIDENCE!);
 expect(ev.startsWith('/private/tmp/willyou-dev35-recovery-b-dev36-')).toBe(true);
 const source=JSON.parse(readFileSync(join(ev,'A105.json'),'utf8')),root=realpathSync(source.fixtureRoot);
 expect(root.startsWith(dirname(ev)+'/tmp/')).toBe(true);
 const f=join(root,'state.sqlite'),closed=JSON.parse(readFileSync(join(root,'cleanup-receipt.json'),'utf8'));
 expect(closed.databaseClosed).toBe(true);expect(existsSync(f+'-wal')).toBe(false);expect(existsSync(f+'-shm')).toBe(false);
 const before=sha(readFileSync(f));const db=new Database(f,{readonly:true,fileMustExist:true});db.pragma('query_only = ON');
 let result:any;
 try{
  expect(db.pragma('integrity_check',{simple:true})).toBe('ok');expect(db.pragma('foreign_key_check')).toEqual([]);
  const store=new AgentStore(db,{artifactDir:join(root,'raw-original-items')}),works=new BotWorkService(db,join(root,'work-content'),{monotonic:()=>0}),
    config=new BotConfigurationService(db,join(root,'config-content')),teams=new BotTeamService(config),
    actors=new BotActorService(works,teams,()=>false),plans=new BotPlanService(works,teams,actors),
    content=new BotContentStore(db,join(root,'work-content')),repo=new BotArtifactRepository(db,content,plans),
    attempts=new BotAttemptService(works,actors,plans,content,repo,undefined,Date.now,store),
    evidence=new BotEvidenceService(attempts,repo),quality=new BotQualityService(attempts,repo,evidence,actors,plans),
    budget=new BotBudgetService(works,new M14ManagedTurnBudget(store)),queue=new DirectoryQueue(store),
    admissions=new BotAdmissionService(store,queue,actors,plans,attempts,quality,budget,'independent-read-only-observer'),life=new M14AttemptLifecycleAuthority(store,queue,admissions),
    authority=new M14ResultAuthority(store,new M14TerminalResultConsumerAuthority(store,life).verify),results=new BotResultService(works,attempts,authority);
  const actual=results.list(source.runId);expect(actual).toEqual(source.rows);expect(actual.map(r=>r.proof.key.resultRevision)).toEqual([2,1]);
  expect(actual.every(r=>r.retainedVerified&&r.consumer?.verified&&r.consumer.kind==='attempt-terminal')).toBe(true);
  const mismatches=[];
  // This is a normal non-existent original revision query, not a modified
  // database or attempted access to a different user's data. Only exact
  // synthetic private recorded identities are used.
  for(const r of actual){
   const attempt=attempts.row(r.attemptId),matching=authority.resolve(attempt,r.proof.key);
   expect(matching).toEqual(r.proof);
   const raw=source.manifests.find((m:any)=>m.resultId===r.id).raw;
   expect(sha(readFileSync(raw.path))).toBe(raw.digest);
   const p=authority.originalManifest(attempt,r.proof).find(x=>x.kind==='assistant-item');
   expect(p).toMatchObject({bytes:raw.bytes,digest:raw.digest});
   const mismatch={...r.proof.key,resultRevision:r.proof.key.resultRevision===1?2:1};
   expect(()=>authority.resolve(attempt,mismatch)).toThrow('真实结果修订');
   mismatches.push({actual:r.proof.key,rejected:mismatch});
  }
  const terminalEvents=db.prepare("SELECT id,kind,causation_id FROM bot_work_events WHERE work_run_id=? AND kind IN ('actual-result-observed','actual-result-consumed') ORDER BY seq").all(source.runId);expect(terminalEvents).toHaveLength(4);
  const notif=db.prepare("SELECT client_input_id,status FROM agent_turns WHERE task_id=? AND client_input_id LIKE 'result-%' ORDER BY rowid").all(source.lead);expect(notif).toHaveLength(2);
  result={physicalDatabase:f,databaseSHA256:before,sourceWorkerPid:closed.workerPid,observerPid:process.pid,samePhysicalPrivateRoot:true,actualSourceRowsReopened:actual,mismatches,terminalEvents,notificationRows:notif,rawEvidence:source.manifests.map((x:any)=>x.raw),queryOnly:true,realProductClasses:true};
 }finally{db.close();}
 expect(sha(readFileSync(f))).toBe(before);expect(existsSync(f+'-wal')).toBe(false);expect(existsSync(f+'-shm')).toBe(false);
 writeFileSync(join(ev,'A105-independent-post-close.json'),JSON.stringify({...result,databaseClosed:!db.open,databaseUnchanged:true},null,2)+'\n',{mode:0o600});
});
