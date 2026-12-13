import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,realpathSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'vitest';
import {botPlanDocumentSchema} from '@frozen/shared/bot-plan';
import {validateBotPlan} from '@frozen/main/core/bots/plan-validation';
import {checkRetained,root,oldRoot,database,exactClosedDatabase,own,planRowsSql,workSql,noChildrenSql,qualificationSql} from './retained.mjs';
import {noteFor,actualControl,collectSettled,activitySql,waitForActivity,writePolicy,outsidePath} from './continuation.mjs';
import {planFor,roles,fixture,offlineIds} from '/private/tmp/willyou-a73-shared-path.l6ymtr50/scenario.mjs';

const witness=checkRetained({includeOriginal:true});
const {work,priorPlan,config,actor}=witness;
const id=(n:number)=>('00000000-1000-4000-8000-'+String(n).padStart(12,'0'));
const values={...offlineIds,revision:work.current_revision_id,requirementDigest:work.requirement_digest,
 ...Object.fromEntries(roles.map(k=>[k,config.members[k].id]))};
const expected=planFor(values);
const context={
 requirement:{id:work.current_revision_id,digest:work.requirement_digest,acceptanceCriteria:fixture.criteria,attachments:[]},
 team:{members:roles.map(role=>({id:config.members[role].id,state:'active',revision:{config:{roleKeys:[role],skills:[]},
   review:role.endsWith('author')?{kind:'required',reviewerInstanceId:config.members[role.replace('author','reviewer')].id}:{kind:'none'}}})),
   ruleRevision:{rules:{ordinaryBugReview:{kind:'none'},rules:[]}}},
};
const validation=(doc:unknown)=>validateBotPlan(botPlanDocumentSchema.parse(doc),context as never).diagnostics;

test('exact actual stored case fails for the same three production schema paths',()=>{
 const parse=botPlanDocumentSchema.safeParse(witness.original);
 assert(!parse.success);
 assert.deepEqual(parse.error.issues.map(x=>x.path.join('.')),JSON.parse(priorPlan.diagnostics_json).map(r=>r.path));
 assert.deepEqual(witness.original.stages.map(x=>Object.keys(x).sort()),[['dependsOn','id','title']]);
 assert(witness.original.entries.every(x=>x.access.policyRef===null));
});

test('minimal corrections of the actual retained input reach write-overlap with the original two authors and no ordering',()=>{
 const fixed=structuredClone(witness.original);
 for(const stage of fixed.stages)delete stage.dependsOn;
 for(const entry of fixed.entries)entry.access.policyRef=writePolicy;
 fixed.baseRevisionId=priorPlan.id;
 fixed.revisionReason='retain exact same-file unordered negative with valid contract shape';
 const diagnostics=validation(fixed);
 assert(diagnostics.some(d=>d.code==='write-overlap'));
 assert.doesNotThrow(()=>actualControl('unordered',{state:'rejected',original:fixed,diagnostics},config.members));
 const hint=noteFor('unordered',priorPlan.id,work,expected);
 for(const needle of ['stage','policyRef',writePolicy,work.id,work.current_revision_id,priorPlan.id,'write-overlap'])assert(hint.includes(needle));
 writeFileSync(join(root,'evidence','actual-original-validation-replay.json'),JSON.stringify({sameInputHash:witness.oldRejectedSha256,
   originalPlan:priorPlan.id,oldDiagnostics:JSON.parse(priorPlan.diagnostics_json).map(({code,path})=>({code,path})),
   appliedOfflineFields:['stages.0.dependsOn','entries.0.access.policyRef','entries.1.access.policyRef','baseRevisionId','revisionReason'],
   correctedDocumentParsed:true,diagnostics:diagnostics.map(({code,path})=>({code,path})),physicalSubmission:false},null,2)+'\n');
});

test('independent out-of-root negative reaches only the exact frozen policy path rejection',()=>{
 const fixed=structuredClone(witness.original);
 for(const stage of fixed.stages)delete stage.dependsOn;
 fixed.entries=fixed.entries.filter(x=>x.id==='first');
 fixed.delivery=fixed.delivery.filter(x=>x.node.itemId==='first');
 fixed.entries[0].access.policyRef=writePolicy;
 fixed.entries[0].access.paths.find(x=>x.operation==='write').path=outsidePath;
 const checked=botPlanDocumentSchema.safeParse(fixed);
 assert(!checked.success);
 const diagnostics=checked.error.issues.map(d=>({code:'schema-invalid',path:d.path.join('.')}));
 assert.deepEqual(diagnostics,[{code:'schema-invalid',path:'entries.0.access.paths.0.path'}]);
 assert.doesNotThrow(()=>actualControl('outside',{state:'rejected',original:fixed,diagnostics},config.members));
 assert.throws(()=>actualControl('outside',{state:'rejected',original:fixed,diagnostics:[...diagnostics,{code:'schema-invalid',path:'stages.0'}]},config.members));
 assert(noteFor('outside',priorPlan.id,work,expected).includes(outsidePath));
});

test('legitimate schema-valid ordered control retains same-file priority, all six original roles and current integrated input',()=>{
 const validated=botPlanDocumentSchema.parse(expected);
 assert.deepEqual(validation(validated),[]);
 const second=validated.entries.find(e=>e.id==='second');
 assert.equal(second?.kind,'task');
 assert.deepEqual(second?.dependsOn,[{itemId:'integrate-first'}]);
 assert(second?.kind==='task'&&second.inputs.some(x=>x.kind==='output'&&x.source.node.itemId==='integrate-first'&&x.versionPolicy==='current'));
 assert.equal(validated.entries.length,6);
 assert.equal(validated.checks.length,2);
 assert(noteFor('ordered',priorPlan.id,work,expected).includes('current')||noteFor('ordered',priorPlan.id,work,expected).includes('当前输出'));
});

test('guard permits new private state but allows old closed database only through exact read-only exception',()=>{
 assert.equal(own(join(root,'evidence')),join(root,'evidence'));
 assert.equal(exactClosedDatabase(),database);
 assert.throws(()=>own(database));
 assert.throws(()=>own(join(oldRoot,'formal-project')));
 assert.throws(()=>exactClosedDatabase(join(oldRoot,'smartdd.db')));
 assert.throws(()=>exactClosedDatabase(database+'-wal'));
 assert.throws(()=>exactClosedDatabase(join(root,'evidence')));
 const alias=join(root,'old-db-symlink-negative');
 symlinkSync(database,alias);
 try{assert.throws(()=>own(alias));assert.throws(()=>exactClosedDatabase(alias));}finally{unlinkSync(alias);}
 assert.equal(realpathSync(root),root);
});

test('same new original Task can save multiple plan revisions, with no early exit on structural rejection',async()=>{
 const turn={turn_id:id(10),task_id:actor.task_id,run_id:id(11),status:'completed',source_kind:'user',native_turn_id:id(12)};
 const admission={state:'released',member_id:actor.instance_id,task_id:actor.task_id,turn_id:turn.turn_id};
 const next={...priorPlan,id:id(13),ordinal:2,source_turn_id:turn.turn_id,source_run_id:turn.run_id};
 const last={...next,id:id(14),ordinal:3,base_revision_id:next.id,plan_digest:'a'.repeat(64)};
 const timeline=[
  {taskId:actor.task_id,rows:[priorPlan,next],turn:{...turn,status:'started'},admission:{...admission,state:'claimed'}},
  {taskId:actor.task_id,rows:[priorPlan,next,last],turn,admission:{...admission,state:'claimed'}},
  {taskId:actor.task_id,rows:[priorPlan,next,last],turn,admission},
 ];
 const scoped=async(samples:typeof timeline)=>{
  const trace:unknown[]=[];
  let index=0;
  const done=await collectSettled({work,actor,prior:[priorPlan],turnId:turn.turn_id,stage:'unordered',
    read:async()=>samples[index++]!,record:v=>trace.push(v),
    wait:async(read,complete)=>{for(const sample of samples){const proof=await read();if(complete(proof))return proof;}throw Error('not settled');}});
  return {done,trace,index};
 };
 const result=await scoped(timeline);
 assert.equal(result.index,3);
 assert.equal(result.done.latest.id,last.id);
 assert.equal(result.trace.length,3);
 await assert.rejects(scoped([timeline[0]]),/not settled/);
 await assert.rejects(scoped([{...timeline[0],taskId:id(22)}]));
 await assert.rejects(scoped([{...timeline[0],rows:[{...priorPlan,id:id(3)},next]}]));
 await assert.rejects(scoped([{...timeline[0],rows:[priorPlan,{...next,source_turn_id:id(23)}]}]));
});

test('frozen migrated SQLite compiles actual continuation queries and scoped activity extends only actual progress',async()=>{
 const source='/private/tmp/willyou-review-runtime-bundle.g46zw5o3/source/drizzle';
 const journal=JSON.parse(readFileSync(join(source,'meta','_journal.json'),'utf8')).entries;
 const ddl=journal.map(row=>readFileSync(join(source,row.tag+'.sql'),'utf8')).join('\n');
 const sql=[workSql(work.id),planRowsSql(work.id),noChildrenSql(work.id),qualificationSql(witness.qualification.reader.requestId),activitySql(work.id,actor.task_id)];
 execFileSync('/usr/bin/sqlite3',['-bail',':memory:'],{input:ddl+'\n'+sql.join(';\n')+';',timeout:5000,stdio:['pipe','pipe','pipe']});
 assert.throws(()=>activitySql(work.id,"unsafe'; SELECT;"));
 const run=async(changed:boolean,max:number)=>{let now=0;return waitForActivity({
   read:async()=>now,done:time=>time>=7100,signal:()=>[{sequence:changed?Math.floor(now/1800):0}],deadline:max,label:'private clock',idleMs:2100,
   now:()=>now,sleep:async delta=>{now+=delta;}
 });};
 assert.equal(await run(true,10000),7500);
 await assert.rejects(run(false,10000),/无新进展时限/);
 await assert.rejects(run(true,5500),/绝对时间上限/);
});
