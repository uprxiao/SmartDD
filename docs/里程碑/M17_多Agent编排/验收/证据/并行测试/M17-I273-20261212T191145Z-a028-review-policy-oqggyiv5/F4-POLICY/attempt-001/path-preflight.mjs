import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, realpathSync, symlinkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { evidenceRoot, inRoot, sha } from './a028-observe.mjs';
import { loadFixture, validatePlan, verifyOwner, observeVisible, recipeSelector } from './a028-actual-ui.mjs';
import { expression, locate } from './geometry.mjs';
import { validatePlan as oldDriverValidation } from '/private/tmp/willyou-a028-cycles.b7l5759h/a028-actual-ui.mjs';

const prior='/private/tmp/willyou-a028-cycles.b7l5759h';
const oldPackage='/private/tmp/willyou-supplement-package.ms1rdqtf';
assert.equal(evidenceRoot,'/private/tmp/willyou-a028-review-policy.oqggyiv5');
assert.equal(realpathSync(evidenceRoot),evidenceRoot);
assert.equal(lstatSync(evidenceRoot).mode&0o777,0o700);
const fixture=loadFixture();
const captured=JSON.parse(readFileSync(join(evidenceRoot,'ies271-closed-plan.json')));
const actual=captured.original.plan.document;
const role={author:actual.entries.find(n=>n.id==='implement').ownerInstanceId,reviewer:actual.entries.find(n=>n.id==='review').ownerInstanceId};
oldDriverValidation(actual,role,fixture);
assert.throws(()=>validatePlan(actual,role,fixture),/host-private document policy literal/);
const sameContract=structuredClone(actual);
sameContract.entries.find(n=>n.id==='review').access.policyRef='willyou-host-private-documents-v1';
validatePlan(sameContract,role,fixture);
for(const casePath of [evidenceRoot,join(prior,'project'),join(oldPackage,'source'),'/private/tmp',join(evidenceRoot,'../willyou-a028-cycles.b7l5759h/project')])
  assert.throws(()=>inRoot(evidenceRoot,casePath));
const link=join(evidenceRoot,'test-escape-symlink');
assert(!existsSync(link));
symlinkSync(join(prior,'project'),link);
try{assert.throws(()=>inRoot(evidenceRoot,link));}finally{unlinkSync(link);}
for(const [path,kind] of [[fixture.project,'directory'],[fixture.recipe.file,'file']]) {
  assert.equal(inRoot(evidenceRoot,path),path);
  assert.equal(kind==='directory'?lstatSync(path).isDirectory():lstatSync(path).isFile(),true);
}
assert(!existsSync(join(evidenceRoot,'owned-node-a028')));
assert(!existsSync(join(evidenceRoot,'proof','actual-start-intent.json')));
let anyAction=false;
const guard={guard(){anyAction=true;throw Error('validation must reject prior or unmatched package before preparing native owner');}};
const oldA71={caseId:'M17-A028',packageSerial:'A71',packageRoot:oldPackage,manifestSha256:captured.signingManifest};
for(const wrong of [oldA71,{...oldA71,packageSerial:'A72'},{...oldA71,packageSerial:'A72',packageRoot:evidenceRoot}])
  await assert.rejects(()=>verifyOwner(guard,wrong));
assert.equal(anyAction,false);
assert(fixture.scenario.roles.lead.includes('policyRef 精确填 willyou-host-private-documents-v1'));
assert(fixture.scenario.roles.lead.includes('不能把 requirement:… 引用作为审核策略'));
assert(!fixture.scenario.roles.lead.includes('每项 access.policyRef 使用真实非空需求引用'));
assert(fixture.scenario.roles.lead.includes('收到第一次漏交后消费原结果并等待正式授权'));
assert(fixture.scenario.roles.author.includes('每条命令单独一个完整新读周期'));
assert.deepEqual(fixture.scenario.paths,{write:['value.mjs'],read:['README.md','validate.mjs']});
const outcome=[];
for(const [input,value] of [['0','0 items\n'],['2','2 items\n']]) {
  const baseline=execFileSync(process.execPath,[join(fixture.project,'validate.mjs'),input],{
    cwd:fixture.project,encoding:'utf8',env:{PATH:'/usr/bin:/bin'},timeout:3000,
  });
  assert.equal(baseline,value);
  outcome.push({input,result:baseline});
}
new Function('return '+expression(observeVisible,recipeSelector,['author-fixture-recipe.json','验证配方']));
new Function('return '+expression(locate,{selector:'[data-testid="bot-work-draft"] button',text:'确认此需求版本'}));
console.log(JSON.stringify({caseId:'M17-A028',scope:'private wrapper and fixture only',oldDriverAcceptedOriginalValidatedPlan:true,
  newDriverRejectsOriginalBeforeLaunch:true,newDriverAcceptsPolicyCorrectedFixture:true,allowedPrivatePaths:2,escapingPathsRejected:6,priorOrMislabeledPackageRejectedBeforeOwnerGuard:3,
  compiledDynamicCdpExpressions:2,localFixture:outcome,fixtureReceiptSha256:sha(readFileSync(join(evidenceRoot,'fixture-receipt.json'))),
  runIssued:false,actualNativeOrCredentialAccess:false},null,2));
