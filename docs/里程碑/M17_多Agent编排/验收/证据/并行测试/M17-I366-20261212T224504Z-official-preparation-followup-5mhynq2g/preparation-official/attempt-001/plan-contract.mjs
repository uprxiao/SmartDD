import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { lstatSync, realpathSync } from 'node:fs';
import { isAbsolute, normalize, relative } from 'node:path';

const reportMarker='已核精确候选软件报告';
const ref=(itemId,outputKey)=>({node:{itemId},outputKey});
const implementation=ref('implement','impl');

export function assertPrivatePath(root,path){
  assert.equal(realpathSync(root),root);
  const child=relative(root,path);
  assert(isAbsolute(path)&&normalize(path)===path&&child&&!child.startsWith('..')&&!isAbsolute(child));
  assert.equal(realpathSync(path),path);
  const stat=lstatSync(path);
  assert.equal(stat.uid,process.getuid());
  return path;
}

const same=(a,b)=>assert.deepEqual([...a].sort(),[...b].sort());
export function assertActualSoftwarePlan(plan,scope){
  assert.equal(new Set([scope.authorId,scope.reviewerId,scope.leadId]).size,3);
  assert.deepEqual(plan.requirement,scope.requirement);
  assert(plan.stages.length&&plan.stages.every(stage=>Object.keys(stage).sort().join(',')==='id,title'));
  assert.equal(plan.entries.length,2);
  const author=plan.entries.find(task=>task.id==='implement');
  const reviewer=plan.entries.find(task=>task.roleKey==='reviewer');
  assert(author&&reviewer&&author!==reviewer);
  for(const [task,role,id] of [[author,'author',scope.authorId],[reviewer,'reviewer',scope.reviewerId]]){
    assert.deepEqual([task.kind,task.roleKey,task.ownerInstanceId,task.integration],['task',role,id,undefined]);
    assert.deepEqual(task.methods,[]);
    assert.deepEqual(task.inputs.filter(input=>input.kind==='requirement'),[{kind:'requirement',...scope.requirement}]);
  }
  assert.deepEqual(author.dependsOn,[]);
  assert.deepEqual(author.inputs.map(i=>i.kind),['requirement']);
  assert.deepEqual(author.acceptanceCriteriaIds,['AC1']);
  assert.deepEqual(author.outputs,[{key:'impl',artifactType:'implementation',template:{kind:'implementation',version:1},purpose:'deliverable'}]);
  assert.deepEqual([author.access.mode,author.access.workspace],['write','isolated-worktree']);
  assert(/^[a-zA-Z0-9][a-zA-Z0-9:._/-]*$/.test(author.access.policyRef));
  assert.deepEqual(author.access.paths.filter(p=>p.operation==='write'),[{path:'value.mjs',operation:'write'}]);
  const reads=author.access.paths.filter(p=>p.operation==='read').map(p=>p.path);
  same(reads,reads.includes('value.mjs')?['value.mjs','validate.mjs']:['validate.mjs']);
  assert(author.access.paths.every(p=>['read','write'].includes(p.operation)));
  assert.equal(author.validation.length,1);
  const [self]=author.validation;
  assert.deepEqual([self.key,self.criterionIds,self.defer,self.documentCheck],['self',['AC1'],undefined,undefined]);

  assert.deepEqual(reviewer.dependsOn,[{itemId:'implement'}]);
  assert.deepEqual(reviewer.inputs.filter(i=>i.kind!=='requirement'),
    [{kind:'output',source:implementation,artifactType:'implementation',versionPolicy:'current'}]);
  assert(reviewer.acceptanceCriteriaIds.includes('AC2')&&reviewer.acceptanceCriteriaIds.every(id=>['AC1','AC2'].includes(id)));
  assert.deepEqual(reviewer.access,{mode:'enforced-read-only',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]});
  assert.deepEqual(reviewer.outputs,[{key:'report',artifactType:'review',template:{kind:'review',version:1},purpose:'review-evidence'}]);
  assert(reviewer.validation.length>=1);
  for(const validation of reviewer.validation){
    assert.deepEqual(validation.documentCheck,{kind:'section-text',outputKey:'report',section:'verdict',match:'contains',text:reportMarker});
    assert.notEqual(validation.criterionIds.length,0);
    assert(validation.criterionIds.every(id=>reviewer.acceptanceCriteriaIds.includes(id)));
    assert.equal(validation.defer,undefined);
  }
  assert(reviewer.validation.some(check=>check.criterionIds.includes('AC2')));
  assert.equal(plan.checks.length,1);
  const [check]=plan.checks;
  assert.deepEqual(check.binding,{kind:'member-review',authorInstanceId:scope.authorId});
  assert.deepEqual(check.target,implementation);
  assert.deepEqual(check.reviewer,{itemId:reviewer.id});
  assert.equal(check.documentChecks,undefined);
  same(check.dimensions.map(d=>({技术:'technical',业务:'business'}[d]??d)),['technical','business']);
  assert.deepEqual(plan.delivery,[implementation]);
  return {writer:{key:author.id},reviewer:{key:reviewer.id}};
}

export function fixturePlan(){
  const scope={authorId:randomUUID(),reviewerId:randomUUID(),leadId:randomUUID(),requirement:{revisionId:randomUUID(),digest:'f'.repeat(64)}};
  const task=(id,role)=>{
    const author=role==='author',criterion=author?'AC1':'AC2';
    return {kind:'task',id,stageId:'stage',roleKey:role,ownerInstanceId:author?scope.authorId:scope.reviewerId,goal:'Synthetic planning-control test',
      acceptanceCriteriaIds:[criterion],dependsOn:author?[]:[{itemId:'implement'}],
      inputs:[{kind:'requirement',...scope.requirement},...author?[]:[{kind:'output',source:structuredClone(implementation),artifactType:'implementation',versionPolicy:'current'}]],
      outputs:[author?{key:'impl',artifactType:'implementation',template:{kind:'implementation',version:1},purpose:'deliverable'}:
        {key:'report',artifactType:'review',template:{kind:'review',version:1},purpose:'review-evidence'}],
      access:author?{mode:'write',policyRef:'synthetic-fixture',workspace:'isolated-worktree',paths:[{path:'value.mjs',operation:'write'},{path:'validate.mjs',operation:'read'}]}:
        {mode:'enforced-read-only',policyRef:'willyou-host-private-documents-v1',workspace:'private-work-documents',paths:[]},
      methods:[],validation:[{key:author?'self':'review-report',criterionIds:[criterion],expected:'Check original evidence',
        ...author?{}:{documentCheck:{kind:'section-text',outputKey:'report',section:'verdict',match:'contains',text:reportMarker}}}],
      failurePolicy:{automaticTransientRetry:0,onBusinessFailure:'rework'}};
  };
  const plan={requirement:scope.requirement,stages:[{id:'stage',title:'Software'}],entries:[task('implement','author'),task('review','reviewer')],
    purpose:'Offline contract input only',baseRevisionId:null,revisionReason:null,
    checks:[{binding:{kind:'member-review',authorInstanceId:scope.authorId},target:structuredClone(implementation),reviewer:{itemId:'review'},dimensions:['technical','business']}],
    delivery:[structuredClone(implementation)]};
  return {scope,plan};
}

export function offlineControls(root){
  assertPrivatePath(root,root+'/retained-project');
  const badPaths=['/private/tmp/willyou-task-transfer-a76.4dtf3d9n/retained-project','/private/tmp/willyou-task-c1-setup.88aooy6s/retained-project','/private/tmp/willyou-task-handover-a75.akl_28hz/retained-project','/private/tmp/willyou-a004-b025-task-origin.UcVs9Sp5',root+'/../willyou-a004-b025-task-origin.UcVs9Sp5',root+'/retained-project/../retained-project',root];
  for(const path of badPaths)assert.throws(()=>assertPrivatePath(root,path));
  const {scope,plan}=fixturePlan();
  assert.deepEqual(assertActualSoftwarePlan(plan,scope),{writer:{key:'implement'},reviewer:{key:'review'}});
  const rejected={
    missingDocumentCheck:p=>delete p.entries[1].validation[0].documentCheck,
    leftOldPolicy:p=>{p.entries[1].access.policyRef='willyou-host-private-documents';},
    unsafelyReadonlyIntent:p=>{p.entries[1].access.mode='read-intent';},
    wrongArtifact:p=>{p.entries[1].inputs[1].source.outputKey='other';},
    unsafePath:p=>{p.entries[0].access.paths.push({path:'docs/spec.md',operation:'write'});},
    wrongFrozenRequirement:p=>{p.requirement.digest='0'.repeat(64);},
    noDependency:p=>{p.entries[1].dependsOn=[];},
    falseMember:p=>{p.entries[1].ownerInstanceId=p.entries[0].ownerInstanceId;},
    documentOnly:p=>{p.entries[0].outputs[0].template.kind='research';},
    missedReviewDimension:p=>p.checks[0].dimensions.pop(),
  };
  for(const [label,mutate] of Object.entries(rejected)){
    const bad=structuredClone(plan);mutate(bad);
    assert.throws(()=>assertActualSoftwarePlan(bad,scope),undefined,label);
  }
  return {contractPositives:1,contractNegatives:Object.keys(rejected),positivePaths:1,negativePaths:badPaths.length};
}
