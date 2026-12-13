import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
assert.equal(realpathSync(here), '/private/tmp/willyou-deferred-software-review.zk49u_yq');
const bundle = '/private/tmp/willyou-parent-delivery-build.7jq79w9_';
const source = join(bundle, 'source/src');
const cases = new Map();
const artifacts = {};
function read(root, relative) {
  const path = join(root, relative);
  assert.equal(realpathSync(path), path);
  const content = readFileSync(path, 'utf8');
  artifacts[path] = createHash('sha256').update(content).digest('hex');
  return content;
}
function bots(name) {
  return read(source, 'main/core/bots/' + name + '.ts');
}
function excerpt(text, start, end) {
  const from = text.indexOf(start);
  const until = text.indexOf(end, from + start.length);
  assert.ok(from >= 0 && until > from && text.lastIndexOf(start) === from, start);
  return text.slice(from, until);
}
function line(text, start) {
  const lines = text.split('\n').filter(value => value.startsWith(start));
  assert.equal(lines.length, 1, start);
  return lines[0].replace(/^export /, '');
}

read(bundle, 'package-verification.json');
const shared = read(source, 'shared/bot-plan.ts');
const native = bots('native-document-work');
const plan = bots('plan-validation');
const manifest = bots('software-verification-manifest');
const snapshot = bots('project-snapshot-inputs');
const privatePolicy = bots('private-lead-workspace');
const nativeAdapter = bots('native-qualification');
const sourceIndex = read(source, 'main/index.ts');
const evidence = bots('evidence-service');
const software = bots('software-evidence-authority');
const m14Evidence = bots('m14-evidence-authority');
const softwareChecks = read(source, 'shared/bot-execution.ts');
const documentEvidence = bots('document-evidence-authority');
const review = bots('code-review-evidence');
const gitInputs = bots('m14-git-input-authority');
const quality = bots('quality-service');
const approval = bots('software-verification-approvals');
const existing = bots('plan-service.test');

const guards = `
${line(shared, 'export const botPlanNodeKey=')}
${line(shared, 'export const botPlanOutputKey=')}
${line(snapshot, 'export const projectSnapshotReadPolicyId=')}
${line(snapshot, 'export const projectTextWorktreePolicyId=')}
${line(snapshot, 'export const projectSnapshotReadAccess=')}
${line(snapshot, 'export const projectTextWorktreeAccess=')}
${line(privatePolicy, 'export const documentWorkPolicyId=')}
${excerpt(native, 'const planTasks=', 'const projectRequests=')}
class Contract {
  d = { nativeAuthor: {}, projectInputs: {} };
${excerpt(native, '  private taskContract(', '  private captureProjectReads(')}
}
function planFinal(validator, integrated, defer, val, ordered) {
  const issue = (code:string) => { throw Error(code); };
  const where = 'fixture';
  const id = 'storage';
  const task = { ownerInstanceId: 'author-storage' };
  const producerOwners = new Set(['author-service']);
  const validatorKey = 'qa';
  const integrator = 'integrate';
  const isBefore = (from:string, to:string) => ordered && from === 'integrate' && to === 'qa';
  const finalValidation = validator.task.validation.find(v => v.key === defer.final.validationKey);
${excerpt(plan, '    if(!validator||!finalValidation||finalValidation.defer', '    const finalKey=')}
}
function confirmedFinal(node, final, criterionIds, recipe) {
  const sameSet = (a,b) => a.length === b.length && a.every(value => b.includes(value));
${excerpt(manifest, '        if(final){', '        if(!sameSet(criterionIds,recipe.cases.map(c=>c.id)))')}
}
({ Contract, planFinal, confirmedFinal });`;
const { Contract, planFinal, confirmedFinal } = runInNewContext(stripTypeScriptTypes(guards), {}, { timeout: 1000 });
const checkGuards = new Contract();
const { supportedPlan } = checkGuards;
const invokeNative = document => supportedPlan.call(checkGuards, document, { rules: [] }, false);
const refs = { candidate:{node:{itemId:'integrate'},outputKey:'candidate'}, qa:{itemId:'qa'} };
const final = { integrated:refs.candidate,validator:refs.qa,validationKey:'end-to-end' };
const criterionIds = Array.from({ length: 28 }, (_, i) => 'AC' + String(i + 1).padStart(2, '0'));
const privateRead = { mode:'enforced-read-only',workspace:'private-work-documents',policyRef:'willyou-host-private-documents-v1',paths:[] };
const snapshotRead = { mode:'enforced-read-only',workspace:'shared-directory',policyRef:'willyou-host-project-snapshot-read-v1',paths:[{operation:'read',path:'service.py'}] };
const base = { kind:'task',id:'qa',ownerInstanceId:'qa-independent',methods:[],
  validation:[{key:final.validationKey,criterionIds}],
  outputs:[{template:{kind:'test-report'},purpose:'test-evidence',key:'report'}],
  inputs:[{kind:'output',source:refs.candidate}] };
const producer = { kind:'task',id:'integrate',ownerInstanceId:'integrator',methods:[],
  access:{mode:'write',workspace:'isolated-worktree',policyRef:'explicit-git-integration',paths:[{path:'service.py',operation:'write'}]},
  integration:{outputKey:'candidate'},outputs:[{key:'candidate',template:{kind:'implementation'}}] };
const teamCheck = { target:refs.candidate,reviewer:refs.qa,binding:{kind:'member-review'} };
const documentCheck = { kind:'section-text',outputKey:'report',section:'result',match:'equals',text:'synthetic report' };
const note = { recipe:{runtime:'python-observer',runs:2}, deferred:{final} };
const capture = fn => { try { fn(); return 'accepted'; } catch (error) { return error.message; } };
const report = (id, access, expected, { check = false, textCheck = false, owner = base.ownerInstanceId, criteria = criterionIds, inputs = base.inputs, ordered = true } = {}) => {
  const qa = { ...base, ownerInstanceId:owner, access, inputs,
    validation:[{ key:final.validationKey,criterionIds:criteria,...(textCheck && {documentCheck}) }] };
  const document = { entries:[producer,qa],checks:check?[teamCheck]:[] };
  const result = [capture(() => planFinal({task:qa},{contract:{task:producer}},note.deferred,{criterionIds},ordered)),
    capture(() => invokeNative(document)),capture(() => confirmedFinal(qa,final,criterionIds,note.recipe))];
  for (const [index, pattern] of expected.entries()) assert.match(result[index], pattern, id+' gate '+index);
  cases.set(id, { planFinal:result[0],nativePlan:result[1],confirmedManifestFinal:result[2] });
};
const ok=/^accepted$/;
const denied=/实际必要验证器未核/;
const scope=/实际原生资格的项目/;
const finalDenied=/^defer-final$/;
report('exact private-only actual terminal QA',privateRead,[finalDenied,denied,ok]);
report('same private carrier with qualifying software check',privateRead,[finalDenied,ok,ok],{check:true});
report('allowlisted shared committed-file carrier',snapshotRead,[ok,denied,ok]);
report('same shared carrier with text check on exact final key',snapshotRead,[ok,ok,/完整判据或复验次数/],{textCheck:true});
report('allowlisted shared carrier registered as software reviewer',snapshotRead,[ok,/必要软件复核须由独立成员在受准私有范围/,ok],{check:true});
report('fixture access in historical A043 positive', {mode:'enforced-read-only',workspace:'shared-directory',policyRef:'fixture-read-actual-scope',paths:[{operation:'read',path:'.'}]}, [ok,scope,ok]);
report('read-only isolated worktree', {...snapshotRead,workspace:'isolated-worktree'}, [finalDenied,scope,ok]);
report('author as final QA denied by plan',snapshotRead,[finalDenied,denied,ok],{owner:'author-storage'});
report('final QA missing a frozen AC is denied',snapshotRead,[finalDenied,denied,/完整判据/],{criteria:criterionIds.slice(1)});
report('final QA missing exact original input is denied',snapshotRead,[finalDenied,denied,ok],{inputs:[]});
report('final QA out of order is denied',snapshotRead,[finalDenied,denied,ok],{ordered:false});
assert.match(sourceIndex,/attachAuthority\(composeM14Evidence\(botNativeEvidence,botNative.evidence,botSoftwareEvidence,botCodeReview\)\)/);
assert.match(evidence,/proof=botEvidenceProofSchema.parse\(this.authority.resolve/);
assert.match(evidence,/observation.kind==='validation-deferred'/);
assert.match(evidence,/this.deferredMissing\(row,target,contract.missing.map/);
assert.match(gitInputs,/verifyMissing\(row:ExecutionAttemptRow,target:BotArtifactView/);
assert.match(nativeAdapter,/if\(!this.qualified\?\.evidence\)throw/);
assert.match(m14Evidence,/observations:\[\{kind:'other'/);
assert.match(software,/observations:\[\{kind:check.kind/);
assert.match(softwareChecks,/z.literal\('final-integration-test'\)/);
assert.match(documentEvidence,/observations:\[\{kind:fact.kind/);
assert.match(review,/kind:'review-observation'/);
for(const adapter of [native,m14Evidence,software,documentEvidence,review]) assert.doesNotMatch(adapter,/validation-deferred/);
assert.doesNotMatch(native,/readonly evidence/);
assert.match(quality,/status:exact\?'DEFERRED':'BLOCKED'/);
assert.match(approval,/const finalTests=botPlanDeferredFinalTests\(document\)/);
assert.match(existing,/inspect:\(\)=>\(\{\.\.\.proof\(approvedRecipes\)/);
console.log(JSON.stringify({test:'I304 read-only frozen source guard subset',scope:'Actual frozen guard source with synthetic inputs; no package, production authority wiring or software execution',cases:Object.fromEntries(cases),deferredEvidenceProducer:{physicalValidatorWired:true,registeredProducerFound:false},sourceDigests:artifacts}, null, 2));
