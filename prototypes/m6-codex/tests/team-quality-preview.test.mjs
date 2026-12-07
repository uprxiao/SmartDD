import test from 'node:test';
import assert from 'node:assert/strict';
import { botLibraryDefinitions, botLibraryTemplates, projectBotTeam } from '../src/project-bot-model.mjs';
import { projectFixtures } from '../src/project-team-model.mjs';
import { seedQualityPolicy, reviewRequirements, qualityOutcome, validateQualityRule } from '../src/team-quality-preview-model.mjs';

const team = projectBotTeam(projectFixtures[0], botLibraryTemplates()[0], botLibraryDefinitions(), 'quality-fixture', {demo:true});
const authorId = team.defaults.developer;
const policy = seedQualityPolicy(team);
const required = reviewRequirements(policy,{codeChanged:true},team.members,authorId);
const receipt = (c,version,state='pass') => ({key:c.key,reviewerId:c.reviewerId,version,state});

test('any real code change requires the two distinct configured instance roles; read-only does not', () => {
  assert.equal(required.length,2);
  assert.ok(required.every(c=>!c.invalid));
  assert.equal(new Set(required.map(c=>c.reviewerId)).size,2);
  assert.equal(qualityOutcome(required,[],1).state,'pending');
  assert.equal(qualityOutcome(reviewRequirements(policy,{},team.members,authorId),[],1).state,'not-applicable');
});
test('one review or stale review cannot authorize delivery and a failed current review requires rework', () => {
  const receipts = [receipt(required[0],1),receipt(required[1],1)];
  assert.equal(qualityOutcome(required,receipts.slice(0,1),1).state,'pending');
  assert.equal(qualityOutcome(required,receipts,1).state,'pass');
  assert.equal(qualityOutcome(required,receipts,2).state,'pending');
  assert.equal(qualityOutcome(required,[receipt(required[0],1),receipt(required[1],1,'fail')],1).state,'fail');
  assert.equal(qualityOutcome(required,[receipt(required[0],1),{...receipt(required[1],1),reviewerId:authorId}],1).state,'pending');
});
test('missing reviewer and self-review block; custom artifact rules use the same matching and gate', () => {
  const missing=team.members.filter(m=>m.id!==required[1].reviewerId);
  assert.equal(qualityOutcome(reviewRequirements(policy,{codeChanged:true},missing,authorId),[],1).state,'blocked');
  assert.equal(qualityOutcome(reviewRequirements(policy,{codeChanged:true},team.members,required[0].reviewerId),[],1).state,'blocked');
  const rule = {id:'custom',name:'资料审校',trigger:'document',checks:[{id:'proof',name:'准确性',reviewerId:required[0].reviewerId}]};
  assert.ok(validateQualityRule(rule,team.members));
  assert.ok(!validateQualityRule({...rule,checks:[...rule.checks,{...rule.checks[0],id:'copy'}]},team.members));
  const custom={revision:2,rules:[rule]};
  assert.equal(qualityOutcome(reviewRequirements(custom,{codeChanged:true},team.members,authorId),[],1).state,'not-applicable');
  const req=reviewRequirements(custom,{document:true},team.members,authorId);
  assert.equal(req.length,1);
  assert.equal(qualityOutcome(req,[receipt(req[0],1)],1).state,'pass');
});
