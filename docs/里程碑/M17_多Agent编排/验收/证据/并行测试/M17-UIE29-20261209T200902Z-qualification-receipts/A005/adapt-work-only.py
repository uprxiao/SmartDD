from pathlib import Path
root=Path(__file__).resolve().parent
p=root/'driver.mjs'
s=(root/'driver.second.mjs').read_text()
s=s.replace("const resume=['--resume','--resume-preflight'].includes(result.mode);", """const workOnly=['--work-only','--work-preflight'].includes(result.mode);
const resume=workOnly||['--resume','--resume-preflight'].includes(result.mode);""")
s=s.replace("saveJSON(resume?'resume-result':'result',result)","saveJSON(workOnly?'work-result':resume?'resume-result':'result',result)")
s=s.replace(" assert.equal(preflight.teams.length,0);assert.equal(preflight.work.length,0);", """ if(workOnly){
  const second=JSON.parse(readFileSync(join(evidence,'resume-result.json')));
  const [newOwner]=second.sessions;
  assert(second.failure.message.includes('493f8802-8c78-429b-8772-d7f924e76d06'));
  assert.deepEqual(newOwner.exit,{pid:newOwner.owner.pid,code:0,signal:null});
  assert.equal(newOwner.processAfter.state,'stopped');assert.equal(newOwner.portAfter,'ECONNREFUSED');assert(newOwner.noWal);
  assert.equal(preflight.teams.length,1);assert.equal(preflight.members.length,1);
  assert.equal(preflight.teams[0].id,'0699c658-2986-4668-a88a-c7fbc3705a49');
  assert.equal(preflight.teams[0].lead_instance_id,'d6de5450-2338-4411-bb8f-ca2ec710b5d0');
  assert.equal(preflight.members[0].template_id,preflight.templateIds[0].id);
 }else assert.equal(preflight.teams.length,0);
 assert.equal(preflight.work.length,0);""")
s=s.replace("assert.equal(preflight.templateIds.length,0);","assert.equal(preflight.templateIds.length,workOnly?1:0);")
s=s.replace("if(result.mode==='--resume-preflight'){\n saveJSON('resume-preflight',", "if(['--resume-preflight','--work-preflight'].includes(result.mode)){\n saveJSON(workOnly?'work-preflight':'resume-preflight',")
s=s.replace(" assert.equal(result.mode,'--resume');\n const prior=JSON.parse(readFileSync(join(evidence,'resume-preflight.json')));",
    " assert.equal(result.mode,workOnly?'--work-only':'--resume');\n const prior=JSON.parse(readFileSync(join(evidence,workOnly?'work-preflight.json':'resume-preflight.json')));")
s=s.replace("assert(!existsSync(join(evidence,'resume-result.json')));","assert(!existsSync(join(evidence,workOnly?'work-result.json':'resume-result.json')));")
s=s.replace("member.sourceTemplateId,worker.id","member.templateId,worker.id")
s=s.replace("async function confirmScope(config){", """async function reopenSingleLead(){
 const projectId=preflight.projects[0].id,existing=preflight.teams[0];
 const p=await readOnly('projects.get',projectId);
 const team=await readOnly('botTeams.team',{projectId,teamId:existing.id});
 const member=team.members[0];
 assert.equal(team.members.length,1);
 assert.equal(team.leadInstanceId,member.id);
 assert.equal(member.templateId,preflight.templateIds[0].id);
 assert.deepEqual(member.revision.config.model,exactModel);
 assert.equal(member.revision.review.kind,'none');
 assert(team.ruleRevision.rules.rules.every(rule=>!rule.enabled));
 const typeId=(await readOnly('botConfig.workTypes')).find(x=>x.name===workType).id;
 assert.deepEqual(member.revision.config.workTypeIds,[typeId]);
 const where=await readOnly('botNativeProfile.status',exactModel);
 assert.equal(where.state,'unavailable');assert.equal(where.detail,'原供应商目标 offering 未确认可用：'+seed.model);
 assert.equal(where.requestId,null);assert.equal(where.proofDigest,null);
 await click({selector:'[data-testid="nav-home"]'});
 await click({selector:projectRow(projectId)+' [data-testid="sidebar-project-team"]'});
 await textAt(group,teamName);
 await btn('管理团队',group+' header button');
 await textAt(teamPanel,teamName);await textAt(teamPanel,'1 位成员');
 await screenshot('03-actual-single-lead-and-own-project-member');
 step('Cold open real project team; original single lead/template and explicit model binding retained',{projectId,teamId:team.id,groupId:team.groupId,memberId:member.id,templateId:member.templateId,typeId,model:exactModel,nativeCardStatus:where});
 return {projectId,team,member,typeId,directoryId:p.dirs.find(x=>x.path===project).id};
}
async function confirmScope(config){""")
s=s.replace("const config=await configure(),out=await confirmScope(config);","const config=workOnly?await reopenSingleLead():await configure();\n const out=await confirmScope(config);")
s=s.replace("await screenshot(resume?'resume-failure':'failure');","await screenshot(workOnly?'work-failure':resume?'resume-failure':'failure');")
p.write_text(s)
