import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {configurationIdentity,fixtureIds,model,roles,labels,materialForConfirmation,actualRules} from './scenario.mjs';
import {freshProject,newDraftMaterials,plannerInput,privateRoot,roleSettings} from './run-materials.mjs';
import {domChecks} from './ui-preparation.mjs';
import {adapterDomChecks,uiForBoundOwner} from './guarded-owner-adapter.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const scope={projectId:randomUUID(),teamId:randomUUID()};
const ids={...Object.fromEntries(Object.keys(roles).map(key=>[key,randomUUID()])),coverageRule:randomUUID(),finalRule:randomUUID(),coverageKey:randomUUID(),finalKey:randomUUID()};
const workTypeId=randomUUID();
const req={id:randomUUID(),digest:sha('offline controlled exact fixture')};
const realShape={...ids,requirement:req.id,reqDigest:req.digest};
const team={projectId:scope.projectId,id:scope.teamId,leadInstanceId:ids.L,state:'active',configRevision:4,
  ruleRevision:{id:randomUUID(),rules:model(realShape).teamRules},
  members:Object.keys(roles).map(key=>({id:ids[key],state:'active',revision:{id:randomUUID(),config:{name:labels[key],roleKeys:[roles[key]]},
    review:key==='A'?{kind:'required',reviewerInstanceId:ids.B}:key==='I'?{kind:'required',reviewerInstanceId:ids.B2}:{kind:'none'}}})),
};
const modelFor=key=>({state:'verified',driverId:['A','I','L'].includes(key)?'offline-codex-shaped':'offline-independent-shaped',
  model:{kind:'profile',profileId:randomUUID(),model:'test-shape-only',effort:'high'},readerReceipt:randomUUID(),writerReceipt:randomUUID()});
const profiles=Object.fromEntries(Object.keys(roles).map(key=>[key,modelFor(key)]));
const path=privateRoot+'/a045-f4-project-bind-control';
const prepared=newDraftMaterials(path,team,scope,workTypeId);
const parsed=JSON.parse(Buffer.from(prepared.requirement.attachments[0].base64,'base64'));
assert.equal(prepared.recipeDigest,sha(Buffer.from(prepared.requirement.attachments[0].base64,'base64')));
assert.deepEqual(parsed.recipes.filter(x=>x.check.kind==='actual-test').map(x=>x.check.binding.checkKey),[ids.finalKey,ids.finalKey]);
assert.deepEqual(roleSettings(workTypeId,profiles).A.roleKeys,['writer']);
assert(plannerInput(team,req,scope).includes(ids.finalKey));
assert.throws(()=>roleSettings(workTypeId,Object.fromEntries(Object.keys(roles).map(key=>[key,{...profiles[key],driverId:'one-controlled-executor'}]))),/two actually verified/);
assert.throws(()=>materialForConfirmation(fixtureIds),/离线身份/);
assert.throws(()=>freshProject(privateRoot+'/a045-f4-project-preflight'),/preflight repository/);
assert.throws(()=>freshProject(privateRoot+'/a045-f4-project-../unexpected'),{name:'AssertionError'});
assert.throws(()=>freshProject('/private/tmp/willyou-actual-final-f4.8ozcraqc/example-project'),{name:'AssertionError'});
const missing=structuredClone(team);
delete missing.ruleRevision.rules.rules[1].checks[0].waitForKinds;
assert.equal(actualRules(missing).hasWait,false);
assert.throws(()=>configurationIdentity(missing,scope),/冻结规则/);
const same=missing.ruleRevision.rules;
const only=structuredClone(same);
only.rules[1].checks[0].waitForKinds=['coverage','review'];
const exercise=[];
const noop=()=>{throw Error('this control cannot perform UI or provider work');};
const invokeFixtureConfig=(name,args)=>exercise.push({name,args});
const p={...scope,expectedTeamRevision:missing.configRevision,expectedRuleRevisionId:missing.ruleRevision.id,rules:only};
const ui=uiForBoundOwner({click:noop,select:noop,obs:noop,pressTab:noop,until:noop,input:noop,checkpoint:noop,
  inspect:async()=>missing,invokeFixtureConfig});
const extra=structuredClone(p);
extra.rules.rules[1].checks[0].dimensions=['lowered'];
await assert.rejects(()=>ui.saveRulesPrerequisite(extra),/may only supply/);
assert.equal(exercise.length,0);
await ui.saveRulesPrerequisite(p);
assert.equal(exercise.length,1);
assert.equal(exercise[0].name,'botTeams.saveRules');
assert.deepEqual(exercise[0].args,p);
for(const f of [...domChecks,...adapterDomChecks]){const expression='('+f.toString()+')';assert.equal(typeof new Function('return '+expression)(),'function');}
console.log(JSON.stringify({actualAppStarted:false,providerAccessed:false,syntheticFixtureControl:true,dynamicCdpCallbacksCompiled:3,
  freshPhysicalFixtureDigest:prepared.recipeDigest, distinctBoundQARecipeIds:2,
  guardControls:['older unrelated root','existing preflight root','out-of-bounds path','offline role or rule id','one engine','missing waitForKinds','frozen-rule mutation beyond waitForKinds']},null,2));
