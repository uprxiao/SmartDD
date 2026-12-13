import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,readFileSync,readdirSync,symlinkSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {root,fixture,planFor,roles,planShape,bindFixture,ownPath,invalidOutside,orderedRequest,plannerRequirement} from './scenario.mjs';
import {frozenGitPaths,frozenReviewerValidation,assertPreparedAuthorScope} from './scope.mjs';

const initial=readFileSync(join(root,'owner-a73.mjs'),'utf8');
const start=initial.indexOf('async function planSample(config)');
const end=initial.indexOf('\nresult.samples=[];',start);
assert(start>=0&&end>start);
const source=initial.slice(start,end);
const a72='/private/tmp/willyou-review-runtime-bundle.g46zw5o3/source/drizzle';
const db=new DatabaseSync(':memory:');
for(const file of readdirSync(a72).filter(name=>/^0.*\.sql$/.test(name)).sort())db.exec(readFileSync(join(a72,file),'utf8'));
const queries=new Set();
const directPath=join(root,'formal-project');
assert.equal(ownPath(directPath),directPath);
for(const bad of ['/private/tmp/willyou-a72-shared-path.pgywsnq7/formal-project','/private/tmp/willyou-shared-path-gciyohea/formal-project',root+'/formal-project/../formal-project',root+'/../formal-project'])
  assert.throws(()=>ownPath(bad));
const link=join(root,'reject-symlink-precheck');
if(!existsSync(link))symlinkSync(directPath,link);
assert.throws(()=>ownPath(link));
const okPaths={mode:'write',workspace:'isolated-worktree',paths:[{path:'state.mjs',operation:'write'},{path:'verify.mjs',operation:'read'}]};
const more={...okPaths,paths:[...okPaths.paths,{path:'state.mjs',operation:'read'}]};
assert.deepEqual(frozenGitPaths(more),frozenGitPaths(okPaths));
for(const extra of [{path:'verify.mjs',operation:'write'},{path:'user-notes.txt',operation:'read'},{path:'../gone',operation:'write'}])
  assert.throws(()=>frozenGitPaths({...okPaths,paths:[...okPaths.paths,extra]}));
const id=n=>'a25400f5-b196-4b85-851e-'+String(n).padStart(12,'0');
const native={attemptId:id(1),turnId:id(2),workspaceId:id(3),base:'c'.repeat(40),branch:'private-checkout',
  readRoots:'["verify.mjs","state.mjs"]',writeRoots:'["state.mjs"]'};
const active={attempt:native.attemptId,turn:native.turnId,workspace:native.workspaceId,base:native.base,branch:native.branch};
assert.equal(assertPreparedAuthorScope(native,active),native);
assert.throws(()=>assertPreparedAuthorScope({...native,readRoots:'["state.mjs","verify.mjs","user-notes.txt"]'},active));
assert.throws(()=>assertPreparedAuthorScope({...native,base:'a'.repeat(40)},active));
assert.throws(()=>assertPreparedAuthorScope({...native,workspaceId:id(4)},active));

async function runControl(mode){
  const projectId=id(9),teamId=id(10),directoryId=id(11),workTypeId=id(12),groupId=id(13),workId=id(14),runId=id(15);
  const revision=id(16),confirmationId=id(17),sourceTask=id(18),requirementDigest='1'.repeat(64),planDigest='2'.repeat(64);
  const selected=Object.fromEntries(roles.map((name,index)=>[name,{id:id(30+index)}]));
  const config={projectId,teamId,directoryId,workTypeId,team:{groupId},members:selected};
  const shape=planFor({...Object.fromEntries(Object.entries(selected).map(([key,val])=>[key,val.id])),revision,requirementDigest});
  if(mode==='missing-review-proof')delete shape.entries[1].validation[0].documentCheck;
  if(mode==='outside-rights'){
    shape.entries[0].access.paths.push({path:'user-notes.txt',operation:'read'});
  }else{
    shape.entries[0].access.paths.push({path:'state.mjs',operation:'read'});
  }
  const planId=id(41), turns=[id(42),id(43),id(44)];
  const history=[],events=[],replyRows=[],userActions=[],saves=new Map();
  let req,stage='none',lastFill,formalVisits=0;
  const planDiagnostics=[
    [{code:'write-overlap',path:'entries.1.access.paths'}],
    [{code:'schema-invalid',path:'entries.0.access.paths.0.path'}],[],
  ];
  function writePlan(){
    const rank=events.length;
    events.push({id:rank===2?planId:id(45+rank),ordinal:rank+1,state:rank===2?'validated':'rejected',
      source_task_id:sourceTask,source_turn_id:turns[rank],plan_digest:planDigest,diagnostics_json:JSON.stringify(planDiagnostics[rank])});
  }
  const getRow=()=>({id:workId,state:stage,run:stage==='accepted'?{id:runId}:null,requirement:req,
    confirmation:{id:confirmationId,revisionId:revision}});
  const ensureScope=arg=>assert.equal(arg.workId,workId);

  const side={
    assert,randomUUID,createHash,uuid:/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,phase:'synthetic-offline',
    fixture,draftFixture:bindFixture(),plannerRequirement,planShape,invalidOutside,orderedRequest,
    group:'group',messages:'msgs',planPane:'pane',projectBots:'mgmt',requirement:'spec',
    root,projectPath:directPath,runtime:join(root,'virtual-no-runtime'),cli:join(root,'virtual-no-login'),
    ids:rows=>rows.map(item=>item.id),sameSet:(a,b)=>assert.deepEqual([...a].sort(),[...b].sort()),
    frozenGitPaths,frozenReviewerValidation,
    fixtureGit:()=>{throw Error('real app observer remains outside this synthetic boundary');},
    fixtureTree:{head:fixture.head},physicalBase:()=>({head:fixture.head}),
    guard:async()=>{},shot:async()=>{},milestone:()=>{},
    save:(label,value,flag)=>{if(flag==='wx')assert(!saves.has(label));saves.set(label,value);},
    app:{invoke:async(name,input)=>{
      assert.equal(name,'botWorks.createDraft');
      assert.equal(stage,'none');
      assert.deepEqual(input.origin,{kind:'group',groupId});
      req={...input.requirement,id:revision,digest:requirementDigest};
      stage='draft';
      return getRow();
    }},
    inspect:async(name,arg)=>{
      if(name==='botWorks.list')return stage==='none'?[]:[getRow()];
      if(name==='botWorks.get'){ensureScope(arg);return getRow();}
      if(name==='botWorks.planningStatus'){ensureScope(arg);return {checks:[{key:'role-and-access',state:'verified'}],
        taskId:events.length?sourceTask:null,originalTurn:events.length?{id:turns[events.length-1],status:'completed'}:null};}
      if(name==='botPlans.current'){ensureScope(arg);return {candidate:{id:planId,digest:planDigest,state:'validated',document:shape}};}
      if(name==='botGroup.list'){ensureScope(arg);return {items:replyRows};}
      if(name==='botWorks.launchHistory'){ensureScope(arg);return history;}
      throw Error('unbound contract read '+name);
    },
    dbRead(sql){
      db.prepare('EXPLAIN QUERY PLAN '+sql).all();queries.add(sql);
      if(sql.includes('FROM bot_plan_revisions'))return events;
      if(sql.includes('FROM bot_work_runs'))return [{formalRuns:0,attempts:0,delegatedChildren:0,
        automaticReviews:mode==='early-review-before-accept'&&history[0]?.state==='prepared'?1:0}];
      if(sql.includes('FROM bot_admissions'))return [{state:'released',member_id:selected.lead.id,status:'completed',native_turn_id:'synthetic-native',
        source_kind:sql.includes(turns[0])?'system':'user'}];
      throw Error('unbound SQL');
    },
    until:async(read,done,label,_ms,reject=()=>false)=>{
      for(let n=0;n<4;n++){const value=await read();if(done(value))return value;assert(!reject(value),label);}
      throw Error(label+' inactive');
    },
    fill:async(_spec,note)=>{lastFill=note;},
    click:async spec=>{
      if(!spec.selector.includes('发送给团队'))return;
      userActions.push('reply');
      const rank=events.length;
      const text=rank===1?invalidOutside:orderedRequest;
      assert.equal(lastFill,text);
      replyRows.push({kind:'reply',text,workId,recipient:{id:mode==='wrong-recipient'?id(88):selected.lead.id},requestId:id(54+rank),
        turnId:turns[rank],state:'queued'});
      writePlan();
    },
    button:async name=>{
      userActions.push(name);
      if(name==='确认此需求版本')stage='confirmed';
      if(name==='由负责人准备计划')writePlan();
      if(name==='运行启动预检'){
        history.push({workId,state:'prepared',receipt:null,checks:[],plan:{id:planId,digest:planDigest},
          requirementRevisionId:revision,expiresAt:Date.now()+60000,prepareId:id(60),clientRequestId:id(61)});
      }
      if(name==='确认启动')stage='accepted';
    },
    observeA021:async args=>{
      formalVisits++;
      assert.equal(args.workId,workId);
      assert.equal(args.runId,runId);
      return 'actual-live-observer-boundary';
    },
  };
  const original=Function(...Object.keys(side),source+'\nreturn planSample;')(...Object.values(side));
  const result=await original(config).then(value=>({value}),error=>({error:error.message}));
  if(mode==='happy'){
    assert.equal(result.value,'actual-live-observer-boundary');
    assert.equal(formalVisits,1);
    assert.equal(userActions.filter(name=>name==='reply').length,2);
    assert.equal(userActions.filter(name=>name==='确认启动').length,1);
    assert.deepEqual(saves.get('actual-unordered-plan').noChild,{formalRuns:0,attempts:0,delegatedChildren:0,automaticReviews:0});
    assert.deepEqual(saves.get('actual-outside-scope-plan').noChild,{formalRuns:0,attempts:0,delegatedChildren:0,automaticReviews:0});
  }else{
    assert(result.error);
    assert.equal(formalVisits,0);
    assert.equal(userActions.includes('运行启动预检'),mode==='early-review-before-accept');
    assert(!userActions.includes('确认启动'));
  }
  return {mode,actualAppStarted:false,simulatedPlanningReceipts:events.length,activatedActualObserver:false,
    reachedLiveObserverBoundary:formalVisits===1,syntheticStartCount:userActions.filter(name=>name==='确认启动').length};
}
const controls=[];
for(const mode of ['happy','wrong-recipient','outside-rights','missing-review-proof','early-review-before-accept'])controls.push(await runControl(mode));
const report={controls,sqlPrepared:queries.size,pathControls:5,preparedScopeRejectedCases:3,
  credentialRootAccessed:false,appStarted:false,listenerOpened:false};
writeFileSync(join(root,'evidence/closure-preflight.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify(report));
