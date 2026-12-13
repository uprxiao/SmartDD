import assert from 'node:assert/strict';
import {actualRules,coverageName,finalName,finalWait,labels,roles,qaDimensions} from './scenario.mjs';

const projectBots='[data-testid="project-bots"]';
const rulesArea=projectBots+' .wy-bot-rules';
const memberDetail=projectBots+' .wy-bot-member-detail';
const memberGrid=projectBots+' .wy-bot-member-grid';
const lastRule=rulesArea+' .wy-bot-rule:last-of-type';
const exact=(s)=>JSON.stringify(s);
const memberRole=(team,key)=>{
  const m=team.members.filter(row=>row.state==='active'&&row.revision.config.roleKeys.includes(roles[key]));
  assert.equal(m.length,1);
  assert.equal(m[0].revision.config.name,labels[key]);
  return m[0];
};
function readRules(selector){
  return [...document.querySelectorAll(selector+' .wy-bot-rule')].map(row=>({
    name:row.querySelector('[aria-label="规则名称"]')?.value,
    kind:row.querySelector('[aria-label="检查类型"]')?.value,
    member:row.querySelector('[aria-label="检查成员"]')?.value,
  }));
}
function readChecks(selector){
  return [...document.querySelectorAll(selector+' .wy-bot-check-box label')].filter(row=>row.textContent.trim().startsWith('独立于')).map(row=>({
    text:row.textContent.trim(),checked:row.querySelector('input')?.checked,
  }));
}

// Call only from the coordinator's already-PID-bound owner with its exact
// background geometry policy. No file, native, provider, or UI is touched by
// importing this module. Mutating paths require the caller's narrow injected
// fixture-config action, outside the Work operations under acceptance.
export async function configureExistingFreshTeam(ui,scope){
  const {click,replaceText,select,obs,pressTab,inspect,until,saveRulesPrerequisite,checkpoint}=ui;
  for(const method of [click,replaceText,select,obs,pressTab,inspect,until,saveRulesPrerequisite,checkpoint])assert.equal(typeof method,'function');
  const get=()=>inspect('botTeams.team',scope);
  let team=await get();
  assert.equal(team.projectId,scope.projectId);
  assert.equal(team.id,scope.teamId);
  assert.equal(team.state,'active');
  assert.equal(team.members.length,Object.keys(roles).length);
  assert.equal(team.leadInstanceId,memberRole(team,'L').id);
  assert.deepEqual(team.ruleRevision.rules,{ordinaryBugReview:{kind:'default-skip'},rules:[]});
  await click({selector:projectBots+' button',text:'管理团队'});
  for(const [author,reviewer] of [['A','B'],['I','B2']]){
    const a=memberRole(team,author),b=memberRole(team,reviewer);
    assert.deepEqual(a.revision.review,{kind:'none'});
    const selector=memberGrid+' button[aria-label='+exact(labels[author]+' · '+a.id)+']';
    await click({selector});
    await click({selector:memberDetail+' button',text:'工作规范'});
    await select({selector:memberDetail+' select[aria-label="独立复核关系"]'},b.id);
    await click({selector:memberDetail+' button',text:'保存版本'});
    team=await until(get,value=>value.members.some(x=>x.id===a.id&&x.revision.id!==a.revision.id&&x.revision.review.kind==='required'&&
      x.revision.review.reviewerInstanceId===b.id),'actual saved independent frozen candidate '+author+'→'+reviewer);
    await checkpoint('ui-member-review-selected',{author:a.id,reviewer:b.id,teamRevision:team.configRevision});
  }
  await click({selector:projectBots+' button',text:'工作规则'});
  for(const rule of [
    {name:coverageName,type:'coverage',artifact:'a045-cases',role:'P',dimensions:['full-contract'],independent:['独立于作者','独立于测试者']},
    {name:finalName,type:'test',artifact:'a045-integrated',role:'Q',dimensions:qaDimensions,independent:['独立于作者','独立于评审者']},
  ]){
    const before=await obs(readRules,rulesArea);
    await click({selector:rulesArea+' button',text:'自定义成果质量规则'});
    await until(()=>obs(readRules,rulesArea),rows=>rows.length===before.length+1&&rows.at(-1).name==='新质量规则','one new exact team rule');
    await replaceText({selector:lastRule+' [aria-label="规则名称"]'},rule.name);
    await replaceText({selector:lastRule+' [aria-label="成果类型"]'},rule.artifact);
    await select({selector:lastRule+' select[aria-label="检查类型"]'},rule.type);
    const actual=memberRole(team,rule.role);
    await select({selector:lastRule+' select[aria-label="检查成员"]'},actual.id);
    await replaceText({selector:lastRule+' .wy-bot-check-box label input:not([type="checkbox"])',label:'独立判决维度'},rule.dimensions.join('、'));
    await pressTab();
    for(const name of ['独立于作者','独立于测试者','独立于评审者']){
      const check=(await obs(readChecks,lastRule)).filter(x=>x.text===name);
      assert.equal(check.length,1);
      if(check[0].checked!==rule.independent.includes(name))
        await click({selector:lastRule+' .wy-bot-check-box label',text:name});
      await until(()=>obs(readChecks,lastRule),rows=>rows.some(x=>x.text===name&&x.checked===rule.independent.includes(name)),'independent role constraint '+name);
    }
    await until(()=>obs(readRules,rulesArea),rows=>rows.filter(x=>x.name===rule.name&&x.kind===rule.type&&x.member===actual.id).length===1,'actual rule choice');
  }
  await click({selector:rulesArea+' button',text:'保存规则新版本'});
  team=await until(get,value=>value.ruleRevision.rules.rules.filter(r=>[coverageName,finalName].includes(r.name)).length===2,'UI saved two exact independent rules');
  const bound=actualRules(team);
  await checkpoint('ui-rule-checkers-selected',{ruleRev:team.ruleRevision.id,coverageRule:bound.coverage.rule.id,coverageKey:bound.coverage.check.key,
    finalRule:bound.final.rule.id,finalKey:bound.final.check.key,A:bound.members.A.id,B:bound.members.B.id,B2:bound.members.B2.id,Q:bound.members.Q.id});
  if(!bound.hasWait){
    const updated=structuredClone(team.ruleRevision.rules);
    const target=updated.rules.find(r=>r.id===bound.final.rule.id);
    assert.deepEqual(target.checks[0],bound.final.check);
    target.checks[0].waitForKinds=[...finalWait];
    await saveRulesPrerequisite({...scope,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,rules:updated});
    team=await until(get,value=>value.ruleRevision.id!==team.ruleRevision.id && actualRules(value).hasWait,'read-only UI field frozen by original configuration service');
    await checkpoint('original-config-api-prerequisite-wait-frozen',{ruleRev:team.ruleRevision.id,waitForKinds:actualRules(team).final.check.waitForKinds});
  }
  assert(actualRules(team).hasWait);
  return team;
}
export const domChecks=[readRules,readChecks];
