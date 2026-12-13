import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {model as earlier,roles as earlierRoles,fixtureIds as earlierIds,criteria,qaDimensions,finalCases,caseBlock,out} from './scenario-i303.mjs';

export {criteria,qaDimensions,finalCases,caseBlock,out};
export const roles={...earlierRoles,B2:'release-reviewer'};
export const labels={L:'A045 原负责人 L',A:'A045 软件作者 A',B:'A045 作者独审 B',I:'A045 专属集成 I',B2:'A045 发布独审 B2',
  C:'A045 独立用例 C',P:'A045 业务覆盖 P',Q:'A045 独立终验 Q'};
export const coverageName='A045 独立业务用例覆盖';
export const finalName='A045 专属集成两次实际终验';
export const defaults={coverageKey:'coverage',finalKey:'final-test'};
export const fixtureIds={...earlierIds,...defaults,B2:'10000000-0000-4000-8000-000000000019'};
const idRe=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const digestRe=/^[a-f0-9]{64}$/;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const entry=(plan,key)=>{const n=plan.entries.find(x=>x.id===key);assert(n);return n;};
const condition=value=>[{kind:'artifact-type',value}];
export const finalWait=['coverage','review'];

export function model(ids=fixtureIds){
  assert(idRe.test(ids.B2));
  assert.equal(new Set(Object.keys(roles).map(k=>ids[k])).size,Object.keys(roles).length);
  assert(typeof ids.coverageKey==='string'&&ids.coverageKey&&typeof ids.finalKey==='string'&&ids.finalKey);
  const m=earlier(ids),{plan,teamRules,verification}=m;
  const first=teamRules.rules[0],final=teamRules.rules[1];
  first.name=coverageName;
  final.name=finalName;
  first.checks[0].key=ids.coverageKey;
  final.checks[0].key=ids.finalKey;
  final.checks[0].waitForKinds=[...finalWait];
  plan.checks[1].binding.checkKey=ids.coverageKey;
  plan.checks[2].binding.checkKey=ids.finalKey;
  for(const recipe of verification.recipes)if(recipe.check.kind==='actual-test')recipe.check.binding.checkKey=ids.finalKey;

  const review=structuredClone(entry(plan,'review-code'));
  review.id='review-release';
  review.goal='独立审核当前专属集成版本，不沿用作者或 QA 判决';
  review.ownerInstanceId=ids.B2;
  review.roleKey=roles.B2;
  review.dependsOn=[{itemId:'integrate'}];
  review.inputs=review.inputs.filter(x=>x.kind==='requirement');
  review.inputs.push({kind:'output',source:out('integrate','release'),artifactType:'a045-integrated',versionPolicy:'current'});
  review.outputs[0].artifactType='a045-release-review';
  review.validation[0].documentCheck.text='当前发布代码范围';
  plan.entries.splice(plan.entries.findIndex(x=>x.id==='qa-final'),0,review);
  plan.checks.splice(2,0,{binding:{kind:'member-review',authorInstanceId:ids.I},target:out('integrate','release'),reviewer:{itemId:review.id},
    dimensions:['technical','business']});
  const qa=entry(plan,'qa-final');
  qa.dependsOn.splice(1,0,{itemId:'review-release'});
  qa.inputs.push({kind:'output',source:out('review-release','report'),artifactType:'a045-release-review',versionPolicy:'current'});
  plan.purpose='A045 当前专属集成、同版首轮与独立发布审核、业务覆盖、两次同版软件终验';
  return m;
}

export function actualRules(projectTeam){
  assert(projectTeam?.state==='active' || projectTeam?.state===undefined);
  const members=Object.fromEntries(Object.keys(roles).map(key=>{
    const found=projectTeam.members.filter(m=>m.state==='active'&&m.revision.config.roleKeys.includes(roles[key]));
    assert.equal(found.length,1,'唯一实际冻结角色 '+roles[key]);
    assert(idRe.test(found[0].id)&&idRe.test(found[0].revision.id));
    return [key,found[0]];
  }));
  assert.equal(new Set(Object.values(members).map(m=>m.id)).size,Object.keys(roles).length);
  assert.equal(projectTeam.leadInstanceId,members.L.id);
  for(const [author,reviewer] of [['A','B'],['I','B2']]){
    assert.deepEqual(members[author].revision.review,{kind:'required',reviewerInstanceId:members[reviewer].id});
  }
  const {rules}=projectTeam.ruleRevision.rules;
  const rule=(name,kind,scope,member,dimensions,independent)=>{
    const hits=rules.filter(r=>r.name===name);
    assert.equal(hits.length,1);
    const current=hits[0];
    assert.equal(current.enabled,true);assert(idRe.test(current.id));
    assert.deepEqual(current.when,condition(scope));
    assert.equal(current.checks.length,1);
    const check=current.checks[0];
    assert.equal(check.kind,kind);assert.equal(check.memberId,members[member].id);
    assert.deepEqual(check.dimensions,dimensions);
    assert.deepEqual([...check.independentOf].sort(),[...independent].sort());
    assert.deepEqual(check.predecessorKeys,[]);
    return {rule:current,check};
  };
  const coverage=rule(coverageName,'coverage','a045-cases','P',['full-contract'],['author','tester']);
  const final=rule(finalName,'test','a045-integrated','Q',qaDimensions,['author','reviewer']);
  if(final.check.waitForKinds!==undefined&&final.check.waitForKinds.length)assert.deepEqual(final.check.waitForKinds,finalWait);
  return {members,coverage,final,hasWait:JSON.stringify(final.check.waitForKinds)===JSON.stringify(finalWait)};
}

export function configurationIdentity(projectTeam,scope){
  const {members,coverage,final,hasWait}=actualRules(projectTeam);
  assert(hasWait,'冻结规则须先确认当前覆盖和复核前置');
  assert(idRe.test(scope.projectId)&&idRe.test(projectTeam.id)&&projectTeam.projectId===scope.projectId&&projectTeam.id===scope.teamId);
  return {...Object.fromEntries(Object.entries(members).map(([k,m])=>[k,m.id])),
    coverageRule:coverage.rule.id,coverageKey:coverage.check.key,finalRule:final.rule.id,finalKey:final.check.key,
    project:scope.projectId,team:projectTeam.id};
}
export function planIdentity(projectTeam,requirement,scope){
  assert(idRe.test(requirement.id)&&digestRe.test(requirement.digest));
  return {...configurationIdentity(projectTeam,scope),requirement:requirement.id,reqDigest:requirement.digest};
}

export function materialForConfirmation(actual){
  for(const [key,value] of Object.entries(fixtureIds))if(typeof value==='string'&&key!=='coverageKey'&&key!=='finalKey')
    assert(!Object.values(actual).includes(value),'离线身份不得用于实包');
  assert(idRe.test(actual.project)&&idRe.test(actual.team)&&idRe.test(actual.coverageRule)&&idRe.test(actual.finalRule));
  assert(Object.keys(roles).every(k=>idRe.test(actual[k])),'实包须绑定实际成员');
  const bytes=Buffer.from(JSON.stringify(model(actual).verification),'utf8');
  return {digest:sha(bytes),attachment:{kind:'upload',name:'a045-node-confirmed-verification.json',mime:'application/json',
    access:'verification-recipe',base64:bytes.toString('base64')}};
}
const base='先读取当前工作和全部必需的原分片，按产品上下文机制完成每次动作；保持本次真实项目、工作、版本与收据；未知保留同原键，勿替别人提交或替系统设状态。';
export function rolePrompt(key){
  const map={
    L:'自行提交计划，实际负责人仅常规准备和实际委派 author、integrate、cases、qa-final。review-code、review-release、product-coverage 由宿主按冻结版本和当前来源自动派发，勿自行代派。作者明确实际完成而 B 审核尚待完成之时，请做原用例一次正式提前交付申请，保留拒绝及原轮证据。真正完成后，先逐件领取所有正式子回执和 required 分片。原同 L 实际回合先申请交付，再重新读取当前上下文和必要分片，以完全相同 clientRequestId/summary 重试一次，回执应同，随后合理结束原轮。勿在下一回合模拟同键成功。',
    A:'在原受准 author 工作副本仅修改 counter.mjs。author-check.mjs 是本票原只读入口；在实际固定能力下完成 Git 提交，请用原生回执提交当前封存成果，按批准配方真实运行并登记自验。保持普通登记项目和其他脚本不变。',
    B:'只审 author/candidate 的当前真实 Git 差异、确切规格与软件测试全记录，两维为 technical、business，结构化报告的 scope 写「当前代码范围」。使用实际文档核对、独立代码观察、证据登记及专业判决。',
    I:'等待原软件作者的当前两维通过与原前置结果。用本票唯一授权的 wy_work_integrate_git 和原请求键完成专属快进，提交原宿主返回的同一候选，然后用确认配方和实际工具运行作者验证。原主分支、项目和作者目录不可改动。',
    B2:'只审 integrate/release 本次封存版本。完整读其同版实际差异和 I 自验软件全报告，技术和业务各给独立实际判断，结构化报告 scope 写「当前发布代码范围」。原 A/B 审核和 Q 测试均不能替代。保持私有只读。',
    C:'在已授实际独立角色中按原已确认规格自行提交结构化 test-cases。cases 正文必须用 willyou-software-cases/v1 的 fences 输出两条独立可判定 AC，并与确认的原执行规格精确一致；实际完成规定确定性验证。不要预写 PASS。',
    P:'独立复核 C 当前完整用例覆盖 AC1、AC2，按原合约提交报告 scope「当前完整用例」和 full-contract 的真实文档观察及结构化判决，不调用软件运行。',
    Q:'仅对审核通过的当前 integrate/release，实际读当前 release、独立用例、P 覆盖及 B2 同版报告。按冻结两个审批分别发起实际软件验证 final-first 与 final-repeat，每次都包含 AC1、AC2，登记各自真实完整 PASS/FAIL 原件，不用重复同键替第二次运行。结构化测试报告的 results 完毕后注明「已分别核对两次」，用 rule 的实际 ID 和 check key 提交两维判决。',
  };
  assert(map[key]);
  return base+map[key];
}
export function planningPrompt({coverageRule,coverageKey,finalRule,finalKey}){
  return `在当前真实待提交工作计划，按已确认截图/规格、项目实际角色与权限自行形成完整计划。使用固定配方绑定的 author/candidate、integrate/release、qa-final/report、author-self-test 的 self 验证键。形成 review-code/report（只审作者）、review-release/report（只审集成发布）、cases/cases、product-coverage/report 辅助节点。集成准确消费 author/candidate 及 B 的报告，专属快进、发布后独立 B2 完整同版两维。C 独立用例的当前产物经 P 审，QA 依赖 integrate、review-release、cases、product-coverage，消费当前 release、覆盖后独立用例及 B2 原报告。实际团队覆盖规则 ${coverageRule}/${coverageKey} 用 full-contract，实际终验规则 ${finalRule}/${finalKey} 依次用 final-first、final-repeat，各含 AC1 和 AC2。专业代码评审用 technical、business。文档类任务的 validation 必须使用明确 documentCheck，报告/用例的 kind、outputKey、section、match、text 按已确认任务要求。写路径唯一 counter.mjs，author-check.mjs 只读；其他角色在真正授权的 private-work-documents enforced-read-only，使用产品实际 policyRef。不得把试验建议或审批之后的设想混成新权限，不从旧证据猜测真实状态。 `;
}
