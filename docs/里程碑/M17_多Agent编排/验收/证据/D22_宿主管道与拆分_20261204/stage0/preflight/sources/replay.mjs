// D22 P0-6. Replay allowlisted prior D21 failure receipts into the new candidate boundaries.
// Recorded source receipts remain immutable; all ledgers below are temporary deterministic fixtures.
import {readFileSync,writeFileSync,realpathSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {createHash} from 'node:crypto';
import {D22Ledger,DELEGATE_SCHEMA,defaultPlanRules} from '../plan-ledger.mjs';
import {HostState,reconcileRelations} from '../host-state.mjs';
import {prepareMethods} from '../native-config.mjs';
const root=realpathSync(process.argv[2]),d21=path.resolve(import.meta.dirname,'../../D21'),archive=path.resolve(d21,'../../../验收/证据/D21_Bot团队自主研发_20261204');
assert(root.startsWith('/private/tmp/willyou-d22-'));
const preflightNative=JSON.parse(readFileSync(process.argv[3],'utf8')),preflightEnvironment=JSON.parse(readFileSync(process.argv[4],'utf8'));
const checks=[];const evidence=path.join(root,'replay-evidence.json');const hash=b=>createHash('sha256').update(b).digest('hex');
const source=(file,parse=true)=>{const bytes=readFileSync(path.join(archive,file));return {file,sha256:hash(bytes),value:parse?JSON.parse(bytes):bytes.toString('utf8')}};
const report=(id,pass,clause,src,facts)=>{checks.push({id,pass,clause,source:src.map(({file,sha256})=>({file,sha256})),facts});save();assert(pass,id)};
const save=()=>writeFileSync(evidence,JSON.stringify({nativeModelTurns:0,scope:'recorded failure shapes; new candidate deterministic functions; no previous private database or native session reused',checks},null,2)+'\n');
const team=JSON.parse(readFileSync(path.join(d21,'team.json'),'utf8'));
const cfg={...team,projectId:'d22-p0-replay',teamId:'d22-p0-replay',workId:'d22-p0-replay',specDigest:hash(readFileSync(path.join(d21,'spec.md'))),planRules:defaultPlanRules({requiredAC:['AC01','AC02','AC03']})};
const a=(profileId,taskId,runId)=>({projectId:cfg.projectId,teamId:cfg.teamId,workId:cfg.workId,planRevision:cfg.planRevision,profileId,taskId,runId});
const lead=a('lead','lead-fixture','lead-run-fixture'),author=a('dev-1','author-fixture','author-run-fixture'),reviewer=a('rev-1','review-fixture','review-run-fixture');
const prepareFixture=(db,{delegate=true}={})=>{
 const l=new D22Ledger(db,cfg);
 const plan={tickets:[{ticket:'core',goal:'Independent frozen AC01–03 only. P0 controlled translation, not an actual proposed D22 main plan.',owner:'dev-1',acceptance:['AC01','AC02','AC03'],outputs:['repair/domain.py'],dependsOn:[],kind:'implementation'}],rationale:'Controlled P0 fixture one independent scope.'};
 l.submitPlan(plan,lead);
 if(delegate){
  const raw={ticket:'core',instructions:'Controlled author fixture for structured receipt replay'};
  const p=l.prepareDelegate(raw,lead);
  l.accept(p.contract.requestKey,{childTaskId:author.taskId,delegationId:'fixture-delegation',state:'queued'});
 }
 return l;
};
try {
 // P1. Each real old failure surface maps to an independently executed zero-model preflight.
 const n=source('main-initial-red/evidence/red-halt.json');
 const envReview=source('main-method-resume/evidence/reviews.json');
 const xcrun=source('controlled-r3-live/methods.json');
 const eperm=source('controlled/evidence/initial-tool-evidence.json');
 const wrongAbi=source('preflight/archive-recheck-wrong-abi.txt',false);
 const exactNative=preflightNative.rows.every(r=>r.status==='PASS'&&r.modelTurns===0&&r.methods.every(m=>r.discovery.names.filter(x=>x===(r.engine==='codex-app-server'?m.expectedNative:m.expectedQualified)).length===1));
 report('P1-skill-namespace',n.value.reason.includes('exact skill name disagreed with plugin namespace')&&exactNative,'actual D21 red and D22 actual native directory preflight, no log inference',[n],{exactNames:true,roles:preflightNative.rows.map(r=>({member:r.member,engine:r.engine,skills:r.discovery.names.filter(n=>r.methods.some(m=>[m.expectedNative,m.expectedQualified].includes(n)))}))});
 const rs=preflightNative.rows.filter(r=>r.role==='reviewer');
 const codex=rs.find(r=>r.engine==='codex-app-server'),claude=rs.find(r=>r.engine==='claude-sdk');
 report('P1-review-tempfile',envReview.value.some(r=>r.response.findings.some(f=>f.includes('无法创建临时目录')))&&codex.directNative.scratch.status!==0&&rs.every(r=>r.hostTests.unittest.status===0&&r.hostTests.markerAbsent),'same old native direct tempfile denial is retained; host-owned bounded snapshot is the new test execution path',[envReview],{nativeCodexScratchBlocked:true,hostScratchUnittest:rs.map(r=>({member:r.member,status:r.hostTests.unittest.status})),designBoundary:'do not allow runtime review direct writes; host tests supply actual evidence'});
 report('P1-xcrun',JSON.stringify(xcrun.value).includes('xcrun_db')&&rs.every(r=>r.hostTests.git.status===0&&!/xcrun_db|xcrun: error/i.test(r.hostTests.git.stderr)),'direct existing CLT Git path under write-limited host policy',[xcrun],{git:rs.map(r=>({member:r.member,stdout:r.hostTests.git.stdout,stderr:r.hostTests.git.stderr}))});
 report('P1-claude-scratch',JSON.stringify(eperm.value).includes('EPERM')&&claude.sandboxProof.exactScratchWritable&&claude.sandboxProof.sharedScratchParentWriteDenied&&claude.directNative.scratch.status===0&&claude.directNative.unittest.status===0,'actual exact cwd scratch child and original OS write denial are preflighted before any model input',[eperm],{sandboxProof:claude.sandboxProof,unittestStatus:claude.directNative.unittest.status});
 const abi=preflightEnvironment.checks.find(c=>c.id==='P0-4');
 report('P1-electron-ABI',wrongAbi.value.includes('NODE_MODULE_VERSION 146')&&abi.pass&&abi.actual.abi==='146'&&abi.actual.result===42,'repository Electron runtime loads native dependency and executes actual SQL; ordinary node red is retained',[wrongAbi],{electron:abi.actual,plainNodeBlocked:abi.plainNodeNegativePreserved});
 // P2. Failed tool-log detector is no longer an authority. Both former shapes are actual archive records.
 const missing=source('main-before-method-resume/evidence/method-evidence.json'),brace=source('main-review-resume/evidence/method-evidence.json'),braceCommands=source('main-review-resume/evidence/tool-evidence.json');
 const missingFail=missing.value.find(r=>!r.pass&&r.facts.every(f=>!f.main&&!f.support&&!f.marker));
 const braceFail=brace.value.find(r=>!r.pass&&r.facts.every(f=>!f.main&&!f.support&&f.marker));
 const braceActual=braceCommands.value.flatMap(r=>r.items??[]).find(i=>i.turnId===braceFail?.turnId&&i.payload?.command?.includes('{SKILL.md,CHECKS.md}'));
 const hdb=new Database(':memory:'),h=new HostState(hdb,{mode:'P0-replay'}),method=prepareMethods(root,team.members.find(m=>m.profileId==='dev-1'),'replay-methods');
 const sent=method.instructions;const methodProof={candidateDelivery:true,packageDigests:method.rows.map(r=>({method:r.name,digest:r.digest})),inputSHA256:hash(sent)};
 h.recordMethod(author.taskId,missingFail.turnId,sent,methodProof);
 h.recordMethod(author.taskId,braceFail.turnId,sent,methodProof);
 report('P2-tool-output-method-detector-inapplicable',!!missingFail&&!!braceFail&&!!braceActual&&h.snapshot().methods.length===2&&method.rows.every(r=>sent.includes(JSON.stringify(readFileSync(r.main,'utf8')))&&sent.includes(JSON.stringify(readFileSync(r.support,'utf8')))),'old failed shell detection is bypassed as a criterion; frozen method full text and delivery hash are new candidate evidence, not proof of model actually reading',[missing,brace,braceCommands],{oldMissingTurn:missingFail.turnId,oldBraceTurn:braceFail.turnId,braceActualCommand:braceActual.payload.command,methodProof,authoritativeMethodRows:h.snapshot().methods});
 const oldFinal=source('controlled/evidence-resume2/verified-controlled-summary.json');
 const workDb=new Database(':memory:'),ledger=prepareFixture(workDb);
 const sha=envReview.value[0].sha;
 ledger.enqueue(author.profileId,author.taskId,'author','core');assert(ledger.admit(author.taskId));
 const args={commit:sha,tests:'Archived-fixture replay; exact commit identifier from historical receipt only; not a fresh author claim.'};
 const proof={head:sha,changedPaths:['repair/domain.py'],scope:'deterministic proof shape (historical SHA)'};
 const toolReceipt=h.receipt('structured-turn','wy_submit_work',args,()=>ledger.submitWork('core',args,author,proof));
 const invalidFinalText='Some prose before a natural-language JSON-like summary. This is display only.';
 let parseFailed=false;try{JSON.parse(invalidFinalText)}catch{parseFailed=true;}
 const replayed=h.receipt('structured-turn','wy_submit_work',args,()=>{throw Error('duplicate storage mutation')});
 report('P2-final-text-parser-eliminated',oldFinal.value.R2.driverPass===false&&oldFinal.value.R2.sourceHarnessError.includes('execution_fault')&&parseFailed&&toolReceipt.accepted&&JSON.stringify(replayed)===JSON.stringify(toolReceipt)&&ledger.snapshot().workSubmissions.length===1,'structured tool receipt advances candidate ledger irrespective of non-JSON natural text; actual old strict-parser failure remains in source evidence',[oldFinal],{oldDriverPass:false,oldSourceError:oldFinal.value.R2.sourceHarnessError.slice(0,500),toolReceipt,duplicateReceipt:replayed,invalidFinalTextRejectedByStrictJSON:parseFailed,nativeModelTurns:0});
 ledger.release(author.taskId,{drained:true,processStopped:true,scope:'deterministic P0 replay'});
 // P3. Actual D21 rejected keys/fields are intentionally absent from the new tool schema.
 const calls=source('main-before-method-resume/evidence/calls.json');
 const oldRejects=calls.value.filter(r=>r.name==='wy_delegate'&&!r.accepted);
 const translatedDb=new Database(':memory:'),translation=prepareFixture(translatedDb,{delegate:false});
 // D21 old 19-AC/9-file core plan would itself violate D22 PL5. Isolate the rejected plumbing fields
 // against a separate valid P0 AC01–03 plan; do not claim acceptance of the old business plan.
 const oldFirst=oldRejects[0],oldBody=JSON.parse(oldFirst.args.instructions),newArgs={ticket:oldBody.ticket,instructions:oldBody.goal};
 const first=translation.prepareDelegate(newArgs,lead),second=translation.prepareDelegate(newArgs,lead);
 const omitted=Object.keys(DELEGATE_SCHEMA.properties).sort().join(',')==='instructions,ticket';
 report('P3-host-filled-fields',oldRejects.length===3&&oldRejects.filter(r=>r.error.includes('E_REQUEST_KEY')).length===2&&oldRejects.some(r=>r.error.includes('E_SCOPE'))&&omitted&&first.contract.workspaceMode==='worktree'&&first.contract.profileId==='dev-1'&&/^[a-f0-9]{64}$/.test(first.contract.requestKey)&&second.action==='query-original'&&second.contract.requestKey===first.contract.requestKey,'same invalid field classes cannot be supplied by new caller; on a valid controlled plan, same ticket and instructions derive the original receipt key',[calls],{oldRejects:oldRejects.map(r=>({error:r.error,requestKey:r.args.requestKey,workspaceMode:r.args.workspaceMode})),newArgsFields:Object.keys(newArgs),derivedFields:{key:first.contract.requestKey,workspaceMode:first.contract.workspaceMode,owner:first.contract.profileId,reviewer:first.contract.reviewer,access:first.contract.access},sameKeyOnReplay:true,scope:'controlled small plan isolates plumbing, old large plan not accepted'});
 translatedDb.close();
 // P4. Translate archived environment FAIL into structured BLOCKED, not count/fabricate a new version.
 const old=envReview.value[0];const oldFinding=old.response.findings.find(f=>f.includes('无法创建临时目录'));
 ledger.enqueue(reviewer.profileId,reviewer.taskId,'review','core');assert(ledger.admit(reviewer.taskId));
 const prior=ledger.readTicket('core');const blocked=ledger.submitReview('core',{sha,verdict:'BLOCKED',issues:[{description:oldFinding,evidence:'Historical D21 environment failure fixture; not an implementation defect.'}]},reviewer,{receiptId:'p0-reviewed-blocked'});
 const after=ledger.readTicket('core');ledger.release(reviewer.taskId,{drained:true,processStopped:true,scope:'deterministic P0 replay'});
 ledger.retryBlockedReview('core','P0 host review sandbox scratch preflight now green');
 const retried=ledger.readTicket('core');
 report('P4-environment-blocked-no-business-count',old.response.verdict==='FAIL'&&old.receipt.failCount===2&&!!oldFinding&&blocked.state==='review_blocked'&&after.fail_count===prior.fail_count&&after.sha===prior.sha&&retried.state==='review_pending'&&retried.sha===prior.sha&&retried.version===prior.version&&ledger.snapshot().workSubmissions.length===1,'explicit BLOCKED retains exact candidate SHA, no business FAIL or new author commit; retry only the review after an explicit repair',[envReview],{old:{verdict:old.response.verdict,failCount:old.receipt.failCount,reason:oldFinding},new:{beforeCount:prior.fail_count,blockedCount:after.fail_count,blockedState:after.state,retryState:retried.state,sha:retried.sha,version:retried.version}});
 workDb.close();hdb.close();
 // P5. Actual D21 two-ticket sample illustrative; fixed >=4 criterion is intentionally removed.
 const oldPlan=source('main-final/evidence/ledger-candidate.json');
 const oldTickets=oldPlan.value.tickets.map(t=>({ticket:t.ticket,contract:JSON.parse(t.contract_json)}));
 const oldCore=oldTickets.find(t=>t.ticket==='core');const oldCoreAC=19; // archived AC01–AC19 from actual instructions, assertion below
 const smallCountDb=new Database(':memory:'),small=new D22Ledger(smallCountDb,cfg);const smallPlan={tickets:[{ticket:'domain',goal:'spec-defined domain subset',owner:'dev-1',acceptance:['AC01','AC02','AC03'],outputs:['repair/domain.py'],dependsOn:[],kind:'implementation'}],rationale:'Single independent scope for replay fixture'};
 const accepted=small.submitPlan(smallPlan,lead);
 report('P5-count-rule-not-applicable',oldTickets.length===2&&oldCore.contract.acceptance.some(x=>/AC01.{1,3}AC19/.test(x))&&oldCore.contract.outputs.length>cfg.planRules.maxFiles&&accepted.plan.tickets.length===1,'user removed ≥4 task threshold; actual old two-ticket sample preserved and fresh small-plan fixture validates no count floor; PL rules and 5 independent full-spec samples are later stages',[oldPlan],{oldCount:oldTickets.length,oldCoreAcceptance:oldCoreAC,oldCoreOutputCount:oldCore.contract.outputs.length,newFixtureCount:accepted.plan.tickets.length,scope:'not full-plan distribution evidence'});
 smallCountDb.close();
 // P6. Reopen fresh persistent state using real prior crash receipt IDs as replay inputs.
 const crash=source('team-restart/prepare-crash-seam.json'),recovery=source('team-restart/verified-team-restart.json');
 const unknown=crash.value.unknown,queued=crash.value.queued;
 const dbPath=path.join(root,'restart-replay.sqlite');let db=new Database(dbPath),host=new HostState(db,{mode:'P0-replay'});host.operation('start','controlled replay');
 const unknownInput=unknown.turnId??unknown.oldTurnId??recovery.value.originalUnknownTurn;
 const queuedInput=queued.turnId??queued.queuedTurnId??recovery.value.originalQueuedTurn;
 const unknownTask=unknown.taskId??unknown.childTaskId,queuedTask=queued.taskId??queued.childTaskId;
 host.reserve(unknownInput,unknownTask,6);host.started(unknownInput,'replay-original-run',unknownInput);host.reserve(queuedInput,queuedTask,6);host.operation('pause','archived crash seam');
 const before=host.snapshot();db.close();db=new Database(dbPath);host=new HostState(db);const reopened=host.snapshot();host.terminal(unknownInput,'unknown');
 const whilePaused=host.reserve('new-before-continue','new-task',6);host.operation('continue','simulated user continue');const oldResend=host.reserve(unknownInput,unknownTask,6),originalQueue=host.reserve(queuedInput,queuedTask,6);
 report('P6-persisted-operation-replay',crash.value.nativeStarts===3&&recovery.value.recoveredStartsBeforeContinue===0&&before.native.length===2&&JSON.stringify(before.native)===JSON.stringify(reopened.native)&&!whilePaused&&!oldResend&&originalQueue,'same HostState code and fresh DB reopen preserves original rows, only explicit continue permits queued reserved inputs; actual same-loop runtime SIGKILL evidence belongs to later stage',[crash,recovery],{unknownInput,queuedInput,before:before.native,reopened:reopened.native,after:host.snapshot().native,oldResend,whilePaused,originalQueue});
 db.close();
 // P7. Replay two actual prior M14 relation rows and final original evidence to new atomic reconciler.
 const relation=source('main-relation-reconcile/relation-reconcile.json'),m14=source('main-final/evidence/m14-ledger.json');
 const current=m14.value.delegations.map(r=>({delegationId:r.delegation_id,taskId:r.child_task_id,prior:r.delivery_state}));
 const rdb=new Database(':memory:');rdb.exec('CREATE TABLE agent_delegations(delegation_id,child_task_id,delivery_state)');
 for(const r of current)rdb.prepare('INSERT INTO agent_delegations VALUES(?,?,?)').run(r.delegationId,r.taskId,r.prior);
 const oldFinalCore=relation.value.results.find(x=>x.prior==='queued_for_parent');
 const proofRows=current.map(r=>{const rr=relation.value.results.find(x=>x.prior===r.prior)||relation.value.results[0];return {taskId:r.taskId,integrated:true,verified:rr.check.pass,sha:rr.currentCommit}});
 const c=reconcileRelations(rdb,proofRows),rowsAfter=rdb.prepare('SELECT * FROM agent_delegations ORDER BY delegation_id').all();
 const failedTurnRetained=oldFinalCore.oldFailedStillFailed===true;
 report('P7-terminal-relation-replay',!!oldFinalCore&&failedTurnRetained&&current.some(r=>r.prior==='queued_for_parent')&&c.length===2&&rowsAfter.every(r=>r.delivery_state==='delivered')&&relation.value.newNativeTurns===0,'actual old residual relation inputs replayed into new atomic candidate reconciler; no source mutation or model call; production receipts and stage 3 gate still needed',[relation,m14],{prior:current,current:rowsAfter,newReconcileChecks:c,priorFailureRetainedInArchive:failedTurnRetained,nativeModelTurns:0});
 rdb.close();
}catch(e){checks.push({id:'REPLAY-ERROR',pass:false,error:String(e.stack??e).slice(0,4000)});save();throw e;}
