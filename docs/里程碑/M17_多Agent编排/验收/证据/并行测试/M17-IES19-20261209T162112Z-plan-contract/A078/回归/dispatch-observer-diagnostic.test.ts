import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {it} from 'vitest';
import {openDbClient} from '../../db/client';
import {SecretsStore} from '../../secrets';
import {AgentService} from '../ai/agent-service';
import {AgentStore} from './agent-store';
import {DelegationService} from './delegation-service';
import {canonicalJson} from '../applications/manifest';
import type {AgentRunService} from './agent-run-service';
import {BotContentStore} from '../bots/content-store';
import {BotConfigurationService} from '../bots/configuration-service';
import {BotWorkService} from '../bots/work-service';
import {BotTeamService} from '../bots/team-service';
import {BotActorService} from '../bots/actor-service';
import {BotPlanService} from '../bots/plan-service';
import {BotArtifactRepository} from '../bots/artifact-repository';
import {BotAttemptService} from '../bots/attempt-service';
import {OfficialBotMethods} from '../bots/official-methods';
import {BotBudgetService} from '../bots/budget-service';
import {BotPrivateLeadWorkspace} from '../bots/private-lead-workspace';
import {BotPrivateWorkspaceService} from '../bots/private-workspace';
import {BotProjectSnapshotInputs} from '../bots/project-snapshot-inputs';
import {NativeProfileQualificationService} from '../bots/native-profile-qualification';
import {NativeDocumentWorkRuntime} from '../bots/native-document-work';
import {ResourceStore} from '../applications/resource-store';

const root='/private/tmp/willyou-a005-native-s5xg37ua',diag=join(root,'dispatch-diagnostic'),data=join(root,'userData');
const hash=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex');
it('reconstructs the original pre-issue author scope using the preserved case database',async()=>{
 const original=join(data,'will-qualification.sqlite'),copy=join(diag,'scope.sqlite');
 const closed=JSON.parse(readFileSync(join(root,'closed-work-audit.json'),'utf8'));
 const baseline=hash(original);assert.equal(baseline,closed.originalFileDigests['will-qualification.sqlite']);
 copyFileSync(original,copy);
 const c=openDbClient(copy);
 try{
  const sqlite=c.sqlite, store=new AgentStore(sqlite), uses=()=>{throw Error('read-only diagnostic never accesses a credential');};
  const agents=new AgentService(c.db,new SecretsStore(c.db,{isAvailable:()=>true,encrypt:uses,decrypt:uses}));
  const runs={} as AgentRunService;
  const methods=new OfficialBotMethods(sqlite,data),config=new BotConfigurationService(sqlite,join(data,'bot-content'));
  const works=new BotWorkService(sqlite,join(data,'bot-work-content'));
  const teams=new BotTeamService(config,Date.now,undefined,works.clock),actors=new BotActorService(works,teams,()=>false);
  const plans=new BotPlanService(works,teams,actors,Date.now,methods),content=new BotContentStore(sqlite,join(data,'bot-work-content'));
  const artifacts=new BotArtifactRepository(sqlite,content,plans),attempts=new BotAttemptService(works,actors,plans,content,artifacts,undefined,Date.now,store);
  const prior=JSON.parse(readFileSync(join(root,'result.json'),'utf8'));
  const resources=new ResourceStore(sqlite,diag);
  const profiles=new NativeProfileQualificationService({store,runs,agents,resolve:async()=>uses(),probeRoot:join(diag,'probes'),groupRoot:join(diag,'groups'),resources,hostContract:prior.hostContract});
  const native=new NativeDocumentWorkRuntime({store,runs,works,teams,actors,plans,attempts,methods,budget:new BotBudgetService(works),profiles,
   privateLeads:new BotPrivateLeadWorkspace(join(data,'bot-private-leads'),store),privateWorkspaces:new BotPrivateWorkspaceService(join(data,'bot-private-attempts'),sqlite,attempts,plans),projectInputs:new BotProjectSnapshotInputs(),businessBusy:()=>false});
  const old=sqlite.prepare('SELECT id,agent_task_id,state FROM bot_execution_attempts').get() as {id:string;agent_task_id:string;state:string};assert.equal(old.state,'failed');
  const reports=sqlite.transaction(()=>{
   // The native delegation receipt was persisted before launch. Reconstruct
   // that state in the disposable copy only, retaining original final state.
   sqlite.prepare("UPDATE bot_execution_attempts SET state='dispatched',settled_at=NULL WHERE id=? AND state='failed'").run(old.id);
   const before=store.task(old.agent_task_id)!, owner=actors.hostBindingForTask(old.agent_task_id)!;
   const proof=profiles.profileProof(owner.model);assert(proof);
   const inspect=native as unknown as {target(id:string):{root:{path:string;device:string;inode:string},profile:{digest:string},native:unknown}};
   try{const scope=inspect.target(old.agent_task_id);return {profileVerified:true,preissueTargetVerified:true,observedCwdMatches:before.cwd===scope.root.path,root:scope.root,proofDigest:scope.profile.digest};}
   catch(error){return {profileVerified:true,preissueTargetVerified:false,reason:error instanceof Error?error.message:'non-Error',proofDigest:proof.digest};}
  })();
  const receiptOnly=Object.create(DelegationService.prototype) as {receipt(row:unknown):Record<string,unknown>};
  const delegation=sqlite.prepare('SELECT * FROM agent_delegations').get();
  const receipt=receiptOnly.receipt(delegation);
  assert.equal(receipt.workspaceMode,'private');
  const omitted=Object.keys(receipt).filter(key=>receipt[key]===undefined).sort();
  assert.deepEqual(omitted,['baseCommit','uncommittedFiles']);
  assert.throws(()=>canonicalJson(receipt),/规范化摘要只接受JSON值/);
  const wire=JSON.parse(JSON.stringify(receipt));
  assert.equal(wire.childTaskId,old.agent_task_id);assert(canonicalJson(wire).includes(old.agent_task_id));
  await profiles.close();
  const afterClose=sqlite.transaction(()=>{
   sqlite.prepare("UPDATE bot_execution_attempts SET state='dispatched',settled_at=NULL WHERE id=?").run(old.id);
   const owner=actors.hostBindingForTask(old.agent_task_id)!;
   assert.equal(profiles.profileProof(owner.model),null);
   return native.isPrivateTask(old.agent_task_id);
  })();
  assert.equal(afterClose,false);
  const timeline={
   observerStoppedAt:JSON.parse(readFileSync(join(root,'result.json'),'utf8')).setupFailure.detail,
   receiptKeysOutsideWire:omitted,actualReceiptCanonicalFails:true,wireCanonicalPasses:true,
   originalChildRejectedAfterProgressStop:sqlite.prepare("SELECT created_at FROM agent_events WHERE task_id=? AND event_type='run.launch_preflight'").pluck().get(old.agent_task_id),
   untouchedLocalScopeBeforeQualificationClose:reports.preissueTargetVerified,noScopeAfterQualificationClose:!afterClose,
  };
  writeFileSync(join(diag,'observation.json'),JSON.stringify({mode:'offline diagnostic in a disposable closed copy',sourceDbSha256:baseline,scope:reports,timeline},null,2)+'\n');
 }finally{c.close();assert.equal(hash(original),baseline);}
},20000);
