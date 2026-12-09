// Private actual official role/rule and persisted candidate plan tests. All native identities explicit synthetic; no model or App.
import {it,expect} from 'vitest';
import {randomUUID} from 'node:crypto';
import {officialPlanFixture,softwarePlan,ref,inputOf,out,rule,ruleCheck,checkTask,activateOfficial} from './formal-b-dev09-official-fixture';
import {createBotTeamController} from './team-controller';
import {record} from './formal-b-fixture';

it('B057 B058 B069 B073 B075 actual official current plan needs design-review exact binding, dual implementation dimensions, coverage and QA ordering; unrelated read-only is not forced',()=>{
 const negative=(mutator:(g:ReturnType<typeof officialPlanFixture>,d:any)=>any,code:string)=>{const g=officialPlanFixture(),d=mutator(g,softwarePlan(g)),p=g.submit(d);expect(p.state).toBe('rejected');expect(p.diagnostics.map(x=>x.code)).toContain(code);expect(g.count('bot_work_runs')).toBe(0);expect(g.count('bot_plan_nodes')).toBe(0);return {candidate:p.id,diagnostics:p.diagnostics};};
 const missingDesign=negative((g,d)=>({...d,checks:d.checks.filter((c:any)=>c.binding.kind!=='member-review')}),'member-review-required');
 const missingReview=negative((_g,d)=>({...d,checks:d.checks.filter((c:any)=>c.target.node.itemId!=='implementation'||c.reviewer.itemId!=='implementation-review')}),'rule-check-required');
 const oneDimension=negative((_g,d)=>({...d,checks:d.checks.map((c:any)=>c.reviewer.itemId==='implementation-review'?{...c,dimensions:['技术/工程']}:c)}),'rule-dimensions');
 const missingCoverage=negative((_g,d)=>({...d,checks:d.checks.filter((c:any)=>c.reviewer.itemId!=='coverage')}),'rule-check-required');
 const earlyQA=negative((g)=>softwarePlan(g,{waitReview:false}),'required-check-order');
 const wrongReviewer=negative((g,d)=>({...d,entries:d.entries.map((t:any)=>t.id==='implementation-review'?{...t,ownerInstanceId:g.author.id,roleKey:'developer'}:t)}),'rule-reviewer');
 const wrongTarget=negative((_g,d)=>({...d,entries:d.entries.map((t:any)=>t.id==='implementation-review'?{...t,inputs:[_g.requirementInput]}:t)}),'check-input');
 const good=officialPlanFixture(),doc=softwarePlan(good),g=activateOfficial(good,doc);expect(g.checked.document?.checks).toHaveLength(4);
 const nodes=g.plans.listCurrentNodes({...g.scope,workRunId:g.runId});expect(nodes).toHaveLength(7);expect(g.count('agent_tasks')).toBe(1); // plan never materializes fictitious tasks
 expect(g.actors.snapshot(g.runId,g.work.id).team.ruleRevision.id).toBe(g.team.ruleRevision.id);
 const designNode=nodes.find(n=>n.nodeKey==='design-review')!,implNode=nodes.find(n=>n.nodeKey==='implementation-review')!;expect(designNode.instanceId).toBe(implNode.instanceId);
 const plain=officialPlanFixture(),readonly=plain.submit(plain.doc([plain.task('one',plain.leader,{access:{mode:'enforced-read-only',policyRef:'read ordinary confirmed material',workspace:'private-work-documents',paths:[]}})]));
 expect(readonly.state).toBe('validated');expect(readonly.document?.checks).toHaveLength(0);
 record('B057-B058-B069-B073-B075-official-valid-and-negative-plan-timeout-fix',{negative:{missingDesign,missingReview,oneDimension,missingCoverage,earlyQA,wrongReviewer,wrongTarget},accepted:{run:g.runId,checks:g.checked.document?.checks,nodes,frozenRules:g.actors.snapshot(g.runId,g.work.id).team.ruleRevision},readonly,actualCreatedAgentTaskCount:g.count('agent_tasks'),boundary:'actual official plan/persistence and diagnostics; native preparation source explicitly synthetic, no scheduler or actual model'});
},30000);

it('B067 B075 B077 frozen OFF and new ON are explicit current project rule revisions; missing ON review rejects, OFF and ON snapshots immutable, another project not changed',()=>{
 const f=officialPlanFixture({bug:true}),old=activateOfficial(f,softwarePlan(f,{design:false,cases:true,review:false})),before=old.actors.snapshot(old.runId,old.work.id),a=old.teams.getTeam({projectId:old.team.projectId,teamId:old.team.id}),b=old.other;
 const on={...a.ruleRevision.rules,ordinaryBugReview:{kind:'required',reviewerInstanceId:old.reviewer.id}};
 const changed=old.teams.saveRules({projectId:a.projectId,teamId:a.id,expectedTeamRevision:a.configRevision,expectedRuleRevisionId:a.ruleRevision.id,rules:on});
 expect(changed.ruleRevision.id).not.toBe(a.ruleRevision.id);expect(changed.ruleRevision.number).toBe(a.ruleRevision.number+1);expect(old.actors.snapshot(old.runId,old.work.id)).toEqual(before);expect(old.teams.getTeam({projectId:b.projectId,teamId:b.id}).ruleRevision.id).toBe(b.ruleRevision.id);
 expect(()=>old.teams.saveRules({projectId:a.projectId,teamId:a.id,expectedTeamRevision:a.configRevision,expectedRuleRevisionId:a.ruleRevision.id,rules:on})).toThrow();
 const next=officialPlanFixture({bug:true,alternateReview:true});const bad=next.submit(softwarePlan(next,{design:false,cases:true,review:false}));
 expect(bad.state).toBe('rejected');expect(bad.diagnostics.some(x=>x.code==='bug-review-required')).toBe(true);expect(next.count('bot_work_runs')).toBe(0);
 const full=officialPlanFixture({bug:true,alternateReview:true}),accepted=activateOfficial(full,softwarePlan(full,{design:false,bugPolicy:true}));
 const snap=accepted.actors.snapshot(accepted.runId,accepted.work.id);expect(snap.team.ruleRevision.rules.ordinaryBugReview).toEqual({kind:'required',reviewerInstanceId:full.reviewer.id});
 const current=accepted.teams.getTeam({projectId:full.team.projectId,teamId:full.team.id});const off=accepted.teams.saveRules({projectId:current.projectId,teamId:current.id,expectedTeamRevision:current.configRevision,expectedRuleRevisionId:current.ruleRevision.id,rules:{...current.ruleRevision.rules,ordinaryBugReview:{kind:'default-skip'}}});
 expect(accepted.actors.snapshot(accepted.runId,accepted.work.id)).toEqual(snap);expect(off.ruleRevision.rules.ordinaryBugReview.kind).toBe('default-skip');
 record('B067-B075-B077-frozen-bug-on-off-plans-timeout-fix',{oldFrozen:before.team.ruleRevision,changed:changed.ruleRevision,foreignUnchanged:b.ruleRevision.id,onOmission:bad,acceptedOn:{run:accepted.runId,frozen:snap.team.ruleRevision,checks:accepted.checked.document?.checks},futureOff:off.ruleRevision,boundary:'separate accepted snapshots and candidate structures; real runtime bug evidence tested separately. No actual native or provider'});
},30000);
