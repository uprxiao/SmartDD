import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {basename} from 'node:path';
import {startFormalWork, proveBeforeAuthorization, authorizeAndContinue, observeVisible} from './a028-actual-ui.mjs';
export async function runA028(s){
 const {guard,inspect,button,tab,click,fill,select,openProject,text,obs,until,shot,milestone,save,dbRead,
   selectors,qualification,model,projectPath,fixture,binding,proof,pieces,fixtureWrite}=s;
 const {group,projectBots,navHome}=selectors;
 const projectName='M17-A028 原任务补交隔离项目';
 const teamTitle='A028 原作者与独立复核';
 const projectDir=projectPath;
 const scenario={...fixture.scenario,authorRole:fixture.scenario.roles.author,leadRole:fixture.scenario.roles.lead,reviewerRole:fixture.scenario.roles.reviewer};
 const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
async function configureTeam(){
 const findProject=async()=>(await inspect('projects.list',{includeArchived:false})).find(p=>p.name===projectName);
 let project=await findProject();
 assert.equal(project,undefined,'The A028 project already exists; use a same-Work continuation');
 {
   await click({selector:navHome});
   await click({selector:'[data-testid="sidebar-new-project"]'});
   await button('新建项目','[role="menuitem"]');
   await fill({selector:'#project-name'},projectName);
   await fill({selector:'#project-dir'},projectDir);
   await button('创建','[role="dialog"] button');
   project=await until(findProject,Boolean,'fresh project');
 }
 const projectId=project.id;
 assert.deepEqual(await inspect('botTeams.list',{projectId,includeArchived:false}),[]);
 const {id:directoryId}=(await inspect('projects.get',projectId)).dirs.find(dir=>dir.path===projectDir);
 assert(uuid.test(projectId)&&uuid.test(directoryId));
 await openProject(projectId);
 await text('main','创建项目数字员工团队');
 const modelProof=await inspect('botNativeProfile.authorStatus',model);
 assert.equal(modelProof.state,'verified',modelProof.detail);
 assert.equal(modelProof.proofDigest,qualification.writer.proofDigest);
 assert.equal(modelProof.requestId,qualification.writer.requestId);
 await guard();
 const workType=(await inspect('botConfig.workTypes')).find(t=>t.name==='功能开发');
 assert(workType);
 const makeSlot=async roleKey=>{
   await guard();
   const template=await fixtureWrite('botConfig.createTemplate',{config:{
     name:{author:'实际实现作者 X',lead:'实际负责人 L',reviewer:'独立软件复核 B',integrator:'独立专属集成员 I'}[roleKey],description:'只使用本轮合成项目及其批准的验收配方',
     avatar:{kind:'initials',color:'#277f86'},workTypeIds:[workType.id],roleKeys:[roleKey],model,skills:[],
     soul:{author:scenario.authorRole,lead:scenario.leadRole,reviewer:scenario.reviewerRole,integrator:scenario.integratorRole}[roleKey],
     scope:'只处理当前外部任务的已授权路径、验收条件和结构化成果。',sop:'先通过当前工作工具读取全部合同与交接；使用实际工具并核对原收据。没有权限或动作失败就据实反馈。'
   }});
   return {slotId:randomUUID(),templateId:template.id,templateRevisionId:template.revision.id};
 };
 const leadSlot=await makeSlot('lead'),authorSlot=await makeSlot('author'),reviewerSlot=await makeSlot('reviewer');

 const created=await fixtureWrite('botTeams.createTeam',{projectId,name:teamTitle,source:{kind:'custom',slots:[leadSlot,authorSlot,reviewerSlot],leadSlotId:leadSlot.slotId}});
 const teamId=created.id,scope={projectId,teamId};
 await click({selector:navHome});await openProject(projectId);
 let team=await inspect('botTeams.team',scope);
 const originalAuthor=team.members.find(x=>x.revision.config.roleKeys.includes('author'));
 const reviewer=team.members.find(x=>x.revision.config.roleKeys.includes('reviewer'));
 assert(originalAuthor&&reviewer&&reviewer.id!==originalAuthor.id&&team.members.length===3);
 await guard();
 await fixtureWrite('botTeams.updateMember',{...scope,instanceId:originalAuthor.id,expectedRevisionId:originalAuthor.revision.id,
   config:originalAuthor.revision.config,review:{kind:'required',reviewerInstanceId:reviewer.id}});
 team=await inspect('botTeams.team',scope);
 const author=team.members.find(x=>x.id===originalAuthor.id);
 assert.deepEqual(author.revision.review,{kind:'required',reviewerInstanceId:reviewer.id});
 assert.notEqual(author.revision.id,originalAuthor.revision.id);
 const surface=await until(async()=>{
   if((await obs(pieces.text,group+' header h1')).includes(teamTitle))return 'group';
   if((await obs(pieces.text,projectBots+' h2')).includes(teamTitle))return 'management';
   return null;
 },Boolean,'exact A028 team surface');
 if(surface==='management')await button('打开团队群',projectBots+' button');
 await text(group+' header h1',teamTitle);
 milestone('isolated-fixture-team-configured',{projectId,teamId,authorId:author.id,reviewerId:reviewer.id,authorRevisionId:author.revision.id,reviewerRevisionId:reviewer.revision.id});
 return {projectId,teamId,directoryId,workTypeId:workType.id,team,author,reviewer};
}

 const config=await configureTeam();
 const {projectId,teamId,directoryId,workTypeId,team,author,reviewer}=config;
 const ready={projectId,teamId,groupId:team.groupId,directoryId,author:author.id,reviewer:reviewer.id,lead:team.leadInstanceId,
  project:projectPath,rolesVerifiedByNormalProduct:true};
 for(const role of ['author','reviewer','lead']){
   const who=team.members.find(m=>m.id===ready[role]);
   assert(who&&who.state==='active');
   assert.deepEqual(who.revision.config.roleKeys,[role]);
   assert.deepEqual(who.revision.config.model,model);
   assert.equal(who.revision.config.soul,fixture.scenario.roles[role]);
 }
 save('fixture-team',ready,'wx');
 const focus=async({scope,title})=>{
   assert.deepEqual([scope.projectId,scope.teamId,title],[projectId,teamId,scenario.title]);
   const selected=()=>obs(observeVisible,group+' .wy-bot-work-detail .wy-bot-detail-head',[title,'Work '+scope.workId.slice(0,12)]);
   if(await selected()===1)return;
   await text(group+' header h1',teamTitle);
   await click({selector:group+' .wy-bot-work-list button strong',text:title});
   await until(selected,n=>n===1,'exact original Work selected by title and key');
 };
 const d={guard:proof,obs,click,fill,select,button,tab,until,shot,inspect,dbRead,openWork:focus,
  openTeam:async row=>{assert.equal(row.teamId,teamId);await text(group+' header h1',teamTitle);},
  prepareDraft:async()=>{
    const clientRequestId=randomUUID();
    const recipe={kind:'upload',name:basename(fixture.recipe.file),mime:'application/json',access:'verification-recipe',base64:readFileSync(fixture.recipe.file).toString('base64')};
    save('a028-f4-draft-fixture-only',{projectId,teamId,directoryId,workTypeId,clientRequestId,recipeSha:fixture.recipe.sha256},'wx');
    const input={projectId,teamId,directoryId,origin:{kind:'group',groupId:team.groupId},clientRequestId,
      requirement:{title:scenario.title,markdown:scenario.requirements,workTypeId,acceptanceCriteria:scenario.criteria,attachments:[recipe]}};
    const prepared=await fixtureWrite('botWorks.createDraft',input);
    await button('管理团队',group+' header button');
    await button('打开团队群',projectBots+' button');
    await focus({scope:{projectId,teamId,workId:prepared.id},title:scenario.title});
    milestone('A028-real-UI-identified-F4-fixture-draft',{workId:prepared.id,fixtureOnly:['team','requirement','recipe']});
    return prepared;
  }};
 const original=await startFormalWork(d,binding,ready);
 milestone('original-confirmed-planned-and-accepted',original);
 const first=await proveBeforeAuthorization(d,binding);
 milestone('initial-author-candidate-but-no-artifact',first);
 const publication=await authorizeAndContinue(d,binding,first.beforeSha);
 milestone('A028-host-accepted-same-candidate-on-original-task',publication);
}
