import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {installA007Ui} from './a007-adapter.mjs';
import {names,roleKey,runA007,verifyRoster} from './a007-ui.mjs';
import {approvedTarget,checkOwner,checkRelease,mark,qualifyPair,quote,readMethods,root,sha,uuid,withinRoot} from './qualify-a76.mjs';
import {bindA76,packageNegatives} from './static/package-binding.mjs';

export const ownerReadMethods=new Set([...readMethods,'botConfig.workTypes','botTeams.list','projects.list','projects.get','agentTasks.snapshot']);
const provision=new Set(['botConfig.createTemplate','botTeams.createTeam','botTeams.updateMember','botTeams.saveRules','agentTasks.create']);
const group='[data-testid="bot-group"]',draft='[data-testid="bot-work-draft"]';
const teamNames={P1:'M17-A007 正式候选测试 G',P2:'M17-A007 P2 独立团队'};
const distinct=values=>assert.equal(new Set(values).size,values.length);
const one=(values,label)=>(assert.equal(values.length,1,label),values[0]);
const publicPaths={P1:join(root,'project-p1'),P2:join(root,'project-p2')};
const note={
  lead:'确认后从真实工具读取本 Work 的冻结合同和同名成员的原 ID。生成本确认稿要求的真实合法计划。受理后只派发作者，独立复核等宿主实际自动派发，不代派、不重发。完整消费原真实结果和全部分片后才走正式交付。',
  author:'先读取本 Work 当前冻结需求和验收对象。按原要求提交只读 generic V1 的 result 正文，正文含当前场景的原标记。本轮实际 documentCheck 须核原版本，按真实产物和自验留收据；手边没有原事实就报告缺项。',
  review:'从宿主读取精确同版作者全文、原自验收据和确认稿，给当前版本技术及业务两维结论。使用 review V1 的 verdict 段，完成真实文档核对再提交原审核。未实读不得写已核。',
  control:'独立 P2 合成对照，当前只登记草稿。没有实际受理前不执行。',
};
const slots={
  L:{name:'M17-A007 负责人 L',roles:['lead'],kind:'codex',note:note.lead},
  A:{name:names.same,roles:[roleKey,'documentation'],kind:'codex',note:note.author},
  A2:{alias:'A'},
  C:{name:names.same,roles:[roleKey],kind:'claude',note:note.author},
  B:{name:'M17-A007 独审 B',roles:['reviewer'],kind:'codex',note:note.review},
  D:{name:'M17-A007 独审 D',roles:['reviewer'],kind:'claude',note:note.review},
  L2:{name:'M17-A007 P2 独立负责人',roles:['lead'],kind:'codex',note:note.control},
  E:{name:'M17-A007 P2 无关成员 E',roles:[roleKey],kind:'codex',note:note.control},
};

export function approvedPublicPair(targets){
  assert(targets&&typeof targets==='object'&&Object.keys(targets).sort().join(',')==='claude,codex',
    'A007 requires two authorized current product Profile targets');
  for(const key of ['codex','claude'])approvedTarget(key,targets[key]);
  assert.notEqual(targets.codex.profileId,targets.claude.profileId);
  return targets;
}

async function prepareFixture(d,qualifications){
  const write=async(method,input)=>{
    assert(provision.has(method)&&typeof d.fixtureWrite==='function');
    await d.guard();
    return d.fixtureWrite(method,input);
  };
  const projects=()=>d.inspect('projects.list',{includeArchived:false});
  assert.deepEqual(await projects(),[]);
  const currentWorkType=one((await d.inspect('botConfig.workTypes')).filter(w=>w.name==='功能开发'),'configured work type');
  const scopes={};
  for(const key of ['P1','P2']){
    const name=names[key],path=withinRoot(root,publicPaths[key]),stat=lstatSync(path,{bigint:true});
    assert(stat.isDirectory()&&(Number(stat.mode)&0o777)===0o700);
    await d.click({selector:'[data-testid="nav-home"]'});
    await d.click({selector:'[data-testid="sidebar-new-project"]'});
    await d.button('新建项目','[role="menuitem"]');
    await d.fill({selector:'#project-name'},name);
    await d.fill({selector:'#project-dir'},path);
    mark('fixture-project-'+key.toLowerCase(),{name,path});
    await d.button('创建','[role="dialog"] button');
    const selected=await d.until(async()=>(await projects()).find(p=>p.name===name),Boolean,'actual project '+key,15000);
    const directory=one((await d.inspect('projects.get',selected.id)).dirs,'one owned directory '+key);
    assert.equal(directory.path,path);
    assert.deepEqual(await d.inspect('botTeams.list',{projectId:selected.id,includeArchived:false}),[]);
    scopes[key]={id:selected.id,directoryId:directory.id,path,name,physical:[String(stat.dev),String(stat.ino)]};
  }
  distinct(Object.values(scopes).flatMap(x=>[x.id,x.directoryId]));
  assert.notDeepEqual(scopes.P1.physical,scopes.P2.physical);
  const templates={};
  for(const [key,spec] of Object.entries(slots)){
    if(spec.alias){templates[key]=templates[spec.alias];continue;}
    const template=await write('botConfig.createTemplate',{config:{
      name:spec.name,description:'原 F1 作用域中的本地合成文档样本',avatar:{kind:'initials',color:'#277f86'},
      workTypeIds:[currentWorkType.id],roleKeys:spec.roles,model:qualifications[spec.kind].target,skills:[],soul:spec.note,
      scope:'仅本次已批准的原作用域、真实需求、私有文档及审核，不读取其他项目。',
      sop:'用真实宿主工具读取当前版本和回执。任何缺项如实保留。',
    }});
    templates[key]={templateId:template.id,templateRevisionId:template.revision.id};
  }
  const members={};
  for(const [key,labels] of [['P1',['L','A','A2','B','C','D']],['P2',['L2','E']]]){
    const p=scopes[key];
    const teamSlots=labels.map(label=>({slotId:randomUUID(),...templates[label]}));
    const created=await write('botTeams.createTeam',{projectId:p.id,name:teamNames[key],
      source:{kind:'custom',slots:teamSlots,leadSlotId:teamSlots[0].slotId}});
    const teamScope={projectId:p.id,teamId:created.id},read=()=>d.inspect('botTeams.team',teamScope);
    let team=await read();
    assert.deepEqual([team.projectId,team.name,team.members.length],[p.id,teamNames[key],labels.length]);
    for(const [i,label] of labels.entries()){
      const member=one(team.members.filter(m=>m.sourceSlotId===teamSlots[i].slotId),'same slot '+label);
      const spec=slots[slots[label].alias??label];
      assert.deepEqual([member.revision.config.name,member.revision.config.roleKeys,member.revision.config.model],
        [spec.name,spec.roles,qualifications[spec.kind].target]);
      members[label]=member.id;
    }
    assert.equal(team.leadInstanceId,members[labels[0]]);
    if(key==='P1'){
      for(const [author,reviewer] of [['A','B'],['C','D'],['A2','B']]){
        const a=one(team.members.filter(m=>m.id===members[author]),'frozen author '+author);
        await write('botTeams.updateMember',{...teamScope,instanceId:a.id,expectedRevisionId:a.revision.id,
          config:a.revision.config,review:{kind:'required',reviewerInstanceId:members[reviewer]}});
        team=await read();
      }
      await write('botTeams.saveRules',{...teamScope,expectedTeamRevision:team.configRevision,
        expectedRuleRevisionId:team.ruleRevision.id,rules:{...team.ruleRevision.rules,roleDefaults:[{roleKey,instanceId:members.A}]}});
      team=await read();
    }
    scopes[key]={...p,teamScope,team};
  }
  distinct(Object.values(members));
  const p=scopes.P2, title='M17-A007 P2 独立普通对照草稿';
  const origin={kind:'group',groupId:p.team.groupId};
  await d.openTeamThroughUi({...p.teamScope,G:p.team.groupId});
  await d.button('新建 Work',group+' header button');
  await d.fill({selector:draft+' input[placeholder="例如：完善工作流中的任务提醒"]'},title);
  await d.select({selector:draft+' select',label:'项目工作目录'},p.directoryId);
  await d.fill({selector:draft+' textarea',label:'需求正文（Markdown）'},'P2 当前独立对照。等待用户确认，只有草稿。');
  await d.fill({selector:draft+' [aria-label="验收条件 1"]'},'保持 P2 作用域及原草稿身份。');
  mark('fixture-p2-draft',{origin,projectId:p.id,teamId:p.team.id,title});
  await d.button('保存需求草稿',draft+' button');
  const p2Work=await d.until(async()=>(await d.inspect('botWorks.list',p.teamScope)).find(w=>w.requirement.title===title),
    w=>w?.state==='draft','separate P2 draft fixture',15000);
  const p1=scopes.P1, tasks={};
  for(const label of ['T','O','Q']){
    const clientTaskId=randomUUID(),target=qualifications.codex.target;
    const created=await write('agentTasks.create',{clientTaskId,projectId:p1.id,dirId:p1.directoryId,cwd:p1.path,title:'M17-A007 普通夹具 '+label,
       profileId:target.profileId,model:target.model,effort:target.effort,tier:'ask',carryExtensions:false});
    assert.equal(created.taskId,clientTaskId);
    tasks[label]=created.taskId;
  }
  const ids={P1:p1.id,P2:p.id,team:p1.team.id,teamP2:p.team.id,directoryId:p1.directoryId,G:p1.team.groupId,...tasks,
    L:members.L,A:members.A,B:members.B,C:members.C,D:members.D,E:members.E};
  verifyRoster(await d.inspect('botTeams.team',p1.teamScope),ids,qualifications);
  mark('f1-fixture-built',{ids,alternateMember:members.A2,p2Work:p2Work.id});
  return {ids,scopes,p2WorkId:p2Work.id,p2Origin:origin,alternateMember:members.A2};
}

async function observeControls(d,fixture,ids){
  assert.deepEqual(ids,fixture.ids);
  const p2=fixture.scopes.P2,p1=fixture.scopes.P1;
  const records={};
  for(const [key,scope] of Object.entries(fixture.scopes)){
    const project=await d.inspect('projects.get',scope.id);
    assert.equal(project.name,names[key]);
    const dir=one(project.dirs,'same exact project directory');
    assert.deepEqual([dir.id,dir.path],[scope.directoryId,scope.path]);
    const stat=lstatSync(withinRoot(root,dir.path),{bigint:true});
    assert.deepEqual([String(stat.dev),String(stat.ino)],scope.physical);
    records[key]={id:scope.id,path:scope.path,name:scope.name};
  }
  const p2Team=await d.inspect('botTeams.team',p2.teamScope);
  assert.deepEqual(p2Team,p2.team);
  assert(p2Team.members.some(m=>m.id===ids.E&&m.state==='active'));
  const p2Work=await d.inspect('botWorks.get',{...p2.teamScope,workId:fixture.p2WorkId,origin:fixture.p2Origin});
  assert.deepEqual([p2Work.id,p2Work.projectId,p2Work.directoryId,p2Work.state,p2Work.run],
    [fixture.p2WorkId,p2.id,p2.directoryId,'draft',null]);
  records.P2={...records.P2,teamId:p2.team.id,memberId:ids.E,work:p2Work};
  const taskIds={T:ids.T,O:ids.O,Q:ids.Q};
  for(const [label,taskId] of Object.entries(taskIds)){
    const snapshot=await d.inspect('agentTasks.snapshot',taskId);
    assert.deepEqual([snapshot.taskId,snapshot.title,snapshot.projectId,snapshot.cwd,snapshot.parentTaskId],
      [taskId,'M17-A007 普通夹具 '+label,p1.id,p1.path,null]);
    assert(!snapshot.workReadOnly&&!snapshot.workSourceTeamId);
    assert.deepEqual(d.dbRead(`SELECT (SELECT count(*) FROM agent_turns WHERE task_id=${quote(taskId)}) AS turns,
      (SELECT count(*) FROM bot_work_actor_bindings WHERE task_id=${quote(taskId)} AND state='active') AS actors`),[{turns:0,actors:0}]);
  }
  const p1Team=await d.inspect('botTeams.team',p1.teamScope);
  const alternative=one(p1Team.members.filter(m=>m.id===fixture.alternateMember),'exact additional same-name member');
  const first=one(p1Team.members.filter(m=>m.id===ids.A),'original A');
  assert.equal(alternative.templateId,first.templateId);
  assert.equal(alternative.revision.config.name,names.same);
  assert.notEqual(alternative.id,first.id);
  for(const m of [...p1Team.members,...p2Team.members])assert.deepEqual(m.revision.config.skills,[]);
  const fact={...records,taskIds,ordinaryTaskHasBot:false,requiredMethodsVerified:true};
  return {...fact,digest:sha(JSON.stringify(fact))};
}

export async function executeA76A007(ownerDriver,targets,{confirmOnce}={}){
  approvedPublicPair(targets);
  const pkg=bindA76();
  execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',pkg.appPath],{timeout:30000,stdio:'pipe'});
  const d=installA007Ui(ownerDriver);
  await checkOwner(d);
  // Check both current targets before sending either one qualification request.
  for(const [engine,target] of Object.entries(targets)){
    const current=await d.inspect('botNativeProfile.status',target);
    assert(['verified','unverified'].includes(current.state),'Unavailable or unresolved exact '+engine+' target');
  }
  const qualification=await qualifyPair(d,targets,{confirmOnce});
  const fixture=await prepareFixture(d,qualification);
  return runA007({...d,observeF1Controls:ids=>observeControls(d,fixture,ids)},fixture.ids,qualification);
}

export function offlineBoundary(){
  const verification=checkRelease();
  const bound=bindA76();
  assert.equal(verification.asarSha256,bound.manifest.asarSha256);
  for(const path of Object.values(publicPaths)){
    assert.equal(realpathSync(path),path);
    assert.equal(lstatSync(path).mode&0o777,0o700);
    assert(readFileSync(join(path,'README.md'),'utf8').includes('A007 F1'));
  }
  return {manifest:verification.asarSha256,sourceProof:bound.sourceProof,packageNegatives:packageNegatives(),
    provisioningMethods:[...provision],ownerReadMethods:[...ownerReadMethods],withoutClaude:'stop before first qualification dispatch or project creation'};
}
