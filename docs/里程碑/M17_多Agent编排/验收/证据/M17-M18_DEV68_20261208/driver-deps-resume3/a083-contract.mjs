// Private synthetic A083 fixtures/driver. No service start, App attach or filesystem reads at import.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {isAbsolute,join,resolve} from 'node:path';
export const ACTIONS=Object.freeze(['ordinaryCancel','scheduleCancel','ordinaryContinue','scheduleContinue']);
export const CONTINUES=Object.freeze(['ordinaryContinue','scheduleContinue']);
export const HISTORIES=Object.freeze(['ordinaryHistory','unknownOriginal']);
export const MODEL='a083-local-fixed-text-only';
export const ENDPOINT='http://127.0.0.1:3425/v1';
export const REPLY=Object.freeze({ordinaryContinue:'A083_LOCAL_ORDINARY_OK',scheduleContinue:'A083_LOCAL_SCHEDULE_OK\nWILLYOU_SCHEDULE_RESULT: COMPLETED'});
export const sha=value=>createHash('sha256').update(value).digest('hex');
export const isUUID=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
export const isSHA=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function privatePath(p){return typeof p==='string'&&p.startsWith('/private/tmp/willyou-')&&isAbsolute(p)&&resolve(p)===p;}
export function validateAudit(a){
 assert(a&&typeof a==='object'&&a.safeToOpenForReadOnlyMigration===true&&a.oldDBBackupAndAllRawRowsExact===true&&a.migrationCount===55&&a.newHostEpochTableAbsent===true,'Require fresh known old migration fixture audit');
 assert(privatePath(a.outer));assert.equal(a.userData,join(a.outer,'userData'));assert.equal(a.home,join(a.outer,'home'));assert.equal(a.db,join(a.userData,'smartdd.db'));assert.equal(a.backup,join(a.outer,'old-verified-backup.sqlite'));assert(a.physical?.[a.db]&&a.physical?.[a.backup]&&isSHA(a.physical[a.db].sha256)&&a.physical[a.db].sha256===a.physical[a.backup].sha256);
 assert(a.oldWorkerStoppedObservation?.exit===0&&JSON.parse(a.oldWorkerStoppedObservation.stdout).state==='stopped');assert(a.physicalSidecarsAbsent&&Object.values(a.physicalSidecarsAbsent).every(v=>v===false));
 assert(a.actualAppLaunches===0&&a.actualModelNativeSpawns===0&&a.networkCallsDuringFixture===0&&a.credentialReadsOrWrites===0);assert(a.privateHomeNoRecognizableCredentialDirs===true&&a.oldGatePhysicalIdentity?.root?.path===a.userData);assert(a.exactFilesNoHolderObserved?.every(x=>x.exit===1&&!x.stdout&&!x.stderr));
 assert.equal(a.counts?.tasks,6);assert.equal(a.counts?.agent_turns,6);assert.equal(a.counts?.agent_bindings,2);assert.equal(a.counts?.schedule_occurrences,2);assert.equal(a.counts?.schedule_workspace_links,2);assert.equal(a.counts?.app_secrets,0);assert.equal(a.counts?.bot_work_runs,0);
 assert(isUUID(a.project?.id)&&isUUID(a.project?.dirId)&&a.project.path===join(a.outer,'project')&&isSHA(a.project.fileSHA256)&&a.project.noRemotes===true);
 const p=a.profile;assert(p?.tool?.kind==='codex'&&p.tool.installed===true&&p.tool.login==='none'&&typeof p.tool.executable==='string'&&p.tool.executable===p.tool.customPath);assert(p?.provider?.preset==='magpie'&&p.provider.hasPublicLocalMode===true&&p.provider.secretRef===null&&p.provider.keyHint===null&&p.provider.authType==='bearer');assert.deepEqual(p.provider.endpoints,{responses:ENDPOINT});assert(p.publicLocalTokenNoSecret===true&&p.networkCalls===0&&p.credentialReadsOrWrites===0);
 assert(isUUID(p.provider.id)&&isUUID(p.config?.id)&&p.config.providerId===p.provider.id&&p.config.source==='provider'&&p.config.available===true&&p.config.defaultModel===MODEL&&p.config.loggedOut===false);assert.deepEqual(p.config.models,[MODEL]);assert(isSHA(p.scheduleIdentity?.compatibility));
 assert.deepEqual(Object.keys(a.acceptedVirginKeys).sort(),[...ACTIONS].sort());assert.deepEqual(Object.keys(a.historicalReadOnlyNeverIssue).sort(),[...HISTORIES].sort());
 const keys=[];for(const action of ACTIONS){const q=a.acceptedVirginKeys[action];assert(q.knownNeverIssued===true&&q.nativeBindingCount===0&&q.runCount===0&&q.selectionRevision===1&&isSHA(q.headVersion));assert(isUUID(q.taskId)&&isUUID(q.turnId)&&isUUID(q.clientInputId));assert(q.sourceKind===(action.startsWith('schedule')?'system':'user'));assert(typeof q.inputText==='string'&&q.inputText.length<=1000);assert(q.inputText.startsWith(action.startsWith('schedule')?(action.endsWith('Continue')?'A083 SCHEDULE CONTINUE ':'A083 SCHEDULE CANCEL '):(action.endsWith('Continue')?'A083 ORDINARY CONTINUE ':'A083 ORDINARY CANCEL ')));if(action.startsWith('ordinary'))assert(q.inputText.includes(q.clientInputId));assert.equal(q.expectedFixedResponse,REPLY[action]??null);
  if(action.startsWith('schedule')){assert(isUUID(q.occurrenceId)&&isUUID(q.planId)&&isUUID(q.workspaceId));assert.equal(q.workspace,join(a.home,'.willyou/worktrees','schedule-'+q.workspaceId));assert(q.originalOccurrenceRevision===1&&q.currentPlanRevision===2&&q.futurePlanDisabled===true&&q.snapshotCompatibility===p.scheduleIdentity.compatibility);assert(a.worktrees?.some(w=>w.path===q.workspace&&w.linkId===q.workspaceId&&w.originalOwnerId===q.occurrenceId&&w.clean===true&&w.noRemote===true&&w.originalHead===a.project.baseCommit));}
  keys.push(q);
 }
 for(const action of HISTORIES){const q=a.historicalReadOnlyNeverIssue[action];assert(isUUID(q.taskId)&&isUUID(q.turnId)&&isUUID(q.clientInputId)&&isUUID(q.runId));assert(q.readOnlyNeverIssue===true&&q.controlledNativeTransportOnly===true&&q.actualNativeProcess===false);assert(q.receiptStatus===(action==='ordinaryHistory'?'completed':'unknown')&&q.runState===(action==='ordinaryHistory'?'stopped':'failed')&&typeof q.nativeId==='string'&&q.nativeId.startsWith('controlled-a083-history-'));keys.push(q);}
 for(const prop of ['taskId','turnId','clientInputId'])assert.equal(new Set(keys.map(q=>q[prop])).size,keys.length);
 assert.equal(new Set(ACTIONS.filter(k=>k.startsWith('schedule')).map(k=>a.acceptedVirginKeys[k].planId)).size,2);assert.equal(new Set(ACTIONS.filter(k=>k.startsWith('schedule')).map(k=>a.acceptedVirginKeys[k].occurrenceId)).size,2);assert.equal(new Set(ACTIONS.filter(k=>k.startsWith('schedule')).map(k=>a.acceptedVirginKeys[k].workspaceId)).size,2);
 return a;
}
export function expectAction(a,action,key){assert(ACTIONS.includes(action),'Only the four exact virgin keys; historical or unknown is never executable');const k=a.acceptedVirginKeys[action];if(key)assert.equal(key.turnId,k.turnId);return k;}
