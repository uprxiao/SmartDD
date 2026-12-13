import assert from 'node:assert/strict';
import { createHash,randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { labels, root, localFixture, roleInputs, assertPath } from './same-name-live.mjs';
const nav='[data-testid="nav-home"]';
const sha=data=>createHash('sha256').update(data).digest('hex');
const one=(list,why)=>(assert.equal(list.length,1,why),list[0]);
const baselineFiles=[
 'M17-M18_DEV17_20261208/DEV17-E-B033-A079/coverage-final.json',
 'M17-M18_DEV14_20261208/DEV14a-E-B/coverage.json',
 'M17-M18_DEV12_20261208/DEV12-app-2/result.json',
];
const archives='/Users/hx/hx/hxWork/SmartDD/docs/里程碑/M17_多Agent编排/验收/证据';
export function baselineReceipts(){return baselineFiles.map(relative=>{
 const file=join(archives,relative),bytes=readFileSync(file);JSON.parse(bytes);return {file,sha256:sha(bytes)};
});}
const classes={L:'lead',A:'author',B:'reviewer',C:'second-reviewer',D:'downstream',PM:'product-manager',E:'unrelated'};
export async function buildFixture(d,profile) {
  const fixture=localFixture();
  const archived=baselineReceipts();
  const projects={};
  for(const short of ['P1','P2']) {
    const label=labels['project'+short];
    const read=async()=>{
      const rows=(await d.inspect('projects.list',{includeArchived:false})).filter(x=>x.name===label);
      assert(rows.length<=1);return rows[0];
    };
    assert.equal(await read(),undefined);
    await d.click({selector:nav});
    await d.click({selector:'[data-testid="sidebar-new-project"]'});
    await d.button('新建项目','[role="menuitem"]');
    await d.fill({selector:'#project-name'},label);
    await d.fill({selector:'#project-dir'},assertPath(fixture.projects[short].path));
    await d.button('创建','[role="dialog"] button');
    const project=await d.until(read,Boolean,'fresh isolated project');
    const whole=await d.inspect('projects.get',project.id);
    projects[short]={id:project.id,dir:one(whole.dirs.filter(x=>x.path===fixture.projects[short].path),'exact private directory').id};
  }
  const templates={};
  for(const [slot,role] of Object.entries(classes)) {
    const name='A029-B037 '+role;
    templates[slot]=await d.fixtureWrite('botConfig.createTemplate',{config:{name,description:'仅本轮私有文档/当前合同，原真实身份顺序',
      avatar:{kind:'initials',color:'#277f86'},workTypeIds:[],roleKeys:[role],model:profile,skills:[],
      soul:roleInputs[slot]??'本用例独立对照，不承接本轮工作。',scope:'只访问当前私有 Work 宿主获准文档，不读普通项目目录。',
      sop:'每次动作先从当前入口读取确切材料，只用宿主授权。保留原结果、原证据和准确版本。'}});
    assert.equal(templates[slot].revision.config.name,name);
  }
  templates.A2=templates.A;templates.A3=templates.A;
  const groups={};
  for(const [which,keys] of [['P1',['L','A','A2','B','C','D','PM']],['P2',['L','A3','E']]]) {
    const slots=keys.map(key=>({key,slotId:randomUUID(),templateId:templates[key].id,templateRevisionId:templates[key].revision.id}));
    const created=await d.fixtureWrite('botTeams.createTeam',{projectId:projects[which].id,name:which==='P1'?labels.team:labels.team+' P2 独立对照',
      source:{kind:'custom',slots:slots.map(({key,...slot})=>slot),leadSlotId:slots[0].slotId}});
    const args={projectId:projects[which].id,teamId:created.id};
    const team=await d.inspect('botTeams.team',args);
    assert.equal(team.members.length,slots.length);
    const members=Object.fromEntries(slots.map(({key,slotId})=>[key,one(team.members.filter(m=>m.sourceSlotId===slotId),'precise template slot and member ID')]));
    assert.equal(team.leadInstanceId,members.L.id);
    if(which==='P1') {
      for(const [member,reviewer] of [['A','B'],['B','C'],['C','D']]) {
        const m=members[member];
        await d.fixtureWrite('botTeams.updateMember',{...args,instanceId:m.id,expectedRevisionId:m.revision.id,config:member==='B'?{...m.revision.config,name:members.A.revision.config.name}:m.revision.config,
          review:{kind:'required',reviewerInstanceId:members[reviewer].id}});
      }
    }
    const final=await d.inspect('botTeams.team',args);
    groups[which]={...args,groupId:final.groupId,memberIds:Object.fromEntries(Object.entries(members).map(([k,v])=>[k,v.id]))};
  }
  const ids={projectId:projects.P1.id,teamId:groups.P1.teamId,groupId:groups.P1.groupId,directoryId:projects.P1.dir,
    projectP2:projects.P2.id,teamP2:groups.P2.teamId,A3:groups.P2.memberIds.A3,E:groups.P2.memberIds.E,...groups.P1.memberIds};
  for(const [k,p] of [['T',projects.P1],['O',projects.P1],['O2',projects.P2],['Q',projects.P1]]) {
    const taskId=randomUUID();
    const exactCwd=p===projects.P1?fixture.projects.P1.path:fixture.projects.P2.path;
    const row=await d.fixtureWrite('agentTasks.create',{clientTaskId:taskId,projectId:p.id,dirId:p.dir,cwd:exactCwd,title:'A029 B037 原普通对照 '+k,
      profileId:profile.profileId,tier:'ask',model:profile.model,effort:profile.effort,carryExtensions:false});
    assert.equal(row.taskId,taskId);ids[k]=row.taskId;
  }
  const anchor=await d.fixtureWrite('botWorks.createDraft',{projectId:projects.P2.id,teamId:groups.P2.teamId,directoryId:projects.P2.dir,origin:{kind:'group',groupId:groups.P2.groupId},
    clientRequestId:randomUUID(),requirement:{title:'A029 / B037 原独立对照 Work P2',markdown:'独立非执行对照，原工作文件不同，验收期间保持草稿和原身份。',workTypeId:null,
      acceptanceCriteria:[{id:'AC1',description:'原 P2 草稿保持，无派发'}],attachments:[]}});
  const relevant=await d.inspect('botTeams.team',{projectId:ids.projectId,teamId:ids.teamId});
  const other=await d.inspect('botTeams.team',{projectId:ids.projectP2,teamId:ids.teamP2});
  const names=(team,key)=>one(team.members.filter(m=>m.id===key),'same fixture member');
  const aTemplate=names(relevant,ids.A).templateId;
  assert.equal(aTemplate,names(other,ids.A3).templateId);
  const oldIds={T:ids.T,O:ids.O,O2:ids.O2,Q:ids.Q};
  const key=x=>{assert.match(x,/^[0-9a-f-]{36}$/);return `'${x}'`;};
  const collect=async()=>{
    await d.guard();
    const p={};
    for(const [side,w] of Object.entries(fixture.projects)) {
      const git=(...args)=>execFileSync('/usr/bin/git',['--no-optional-locks','-C',w.path,...args],{encoding:'utf8',timeout:4000,
        env:{PATH:'/usr/bin:/bin',HOME:join(root,'git-home'),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_ALLOW_PROTOCOL:''}}).trim();
      const head=git('rev-parse','HEAD');assert.equal(git('status','--porcelain=v1'),'');
      const fileHashes=Object.fromEntries(Object.keys(w.fileHashes).map(name=>[name,sha(readFileSync(assertPath(join(w.path,name))))]));
      p[side]={projectId:projects[side].id,physicalPath:w.path,head,digest:sha(JSON.stringify({head,fileHashes}))};
    }
    const p2=await d.inspect('botWorks.get',{projectId:ids.projectP2,teamId:ids.teamP2,workId:anchor.id,origin:{kind:'group',groupId:groups.P2.groupId}});
    assert.equal(p2.state,'draft');assert.equal(p2.run,null);
    const activeTasks=(await d.inspect('agentTasks.list')).filter(r=>Object.values(oldIds).includes(r.taskId??r.id));
    assert.equal(activeTasks.length,4);
    const blocks=Object.values(oldIds).map(key).join(',');
    const links=d.dbRead(`SELECT count(*) AS n FROM bot_work_actor_bindings WHERE task_id IN (${blocks})`)[0].n;
    assert.equal(d.dbRead(`SELECT count(*) AS n FROM agent_turns WHERE task_id IN (${blocks})`)[0].n,0);
    return {projects:{P1:{...p.P1,primaryTemplateId:aTemplate},P2:{...p.P2,teamId:ids.teamP2,unrelatedMemberId:ids.E,homonymousMemberId:ids.A3,homonymousTemplateId:aTemplate}},
      independentWork:{projectId:ids.projectP2,id:p2.id,digest:p2.requirement.digest},originalTasks:oldIds,ordinaryBotLinks:links,
      currentScopedMethodsVerified:relevant.members.every(m=>m.revision.config.skills.length===0),currentFrozenMemberScopesVerified:relevant.members.every(m=>m.revision.config.scope.includes('私有 Work')),
      ordinaryFilesBrowserPtyBaselineVerified:archived.length===3,ordinaryBaselineSource:archived};
  };
  return {ids,collect};
}
