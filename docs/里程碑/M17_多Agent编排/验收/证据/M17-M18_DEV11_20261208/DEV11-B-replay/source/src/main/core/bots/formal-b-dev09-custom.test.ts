// Private U/I actual generic non-software plan and work evidence. No native or external publication.
import {it,expect} from 'vitest';
import {randomUUID} from 'node:crypto';
import {contentPlanFixture} from './formal-b-dev09-content-fixture';
import {officialPlanFixture,softwarePlan,activateOfficial,ref,inputOf,out} from './formal-b-dev09-official-fixture';
import {record} from './formal-b-fixture';
it('B079 actual independent four-role custom content team uses same host plan and typed fact gate; wrong reference remains FAIL, same author revised, no software-specific role',()=>{
 const f=contentPlanFixture(),foreign=f.other,ruleId=randomUUID(),team=f.teams.getTeam({projectId:f.team.projectId,teamId:f.team.id});
 expect(team.members.map(m=>m.revision.config.roleKeys[0]).sort()).toEqual(['coordinator','fact-reviewer','lead','writer']);
 f.teams.saveRules({projectId:team.projectId,teamId:team.id,expectedTeamRevision:team.configRevision,expectedRuleRevisionId:team.ruleRevision.id,rules:{ordinaryBugReview:{kind:'default-skip'},rules:[{id:ruleId,name:'内容事实验证',enabled:true,when:[{kind:'artifact-type',value:'fact-document'}],checks:[{key:'facts',kind:'review',memberId:f.reviewer.id,dimensions:['来源','事实'],independentOf:['author'],predecessorKeys:[]}]}]}});
 const data=f.task('source',f.tester,{outputs:[{key:'out',artifactType:'source-document',template:{kind:'generic',version:1},purpose:'support'}]}),
 draft=f.task('draft',f.author,{dependsOn:[{itemId:'source'}],inputs:[inputOf('source','source-document')],outputs:[{key:'out',artifactType:'fact-document',template:{kind:'generic',version:1},purpose:'deliverable'}]}),
 review=f.task('fact-check',f.reviewer,{dependsOn:[{itemId:'draft'}],inputs:[inputOf('draft','fact-document')],acceptanceCriteriaIds:[],outputs:[out('review','review-evidence','report')],validation:[{key:'check',criterionIds:[],expected:'当前来源及事实逐项复核'}]});
 const check={binding:{kind:'team-rule' as const,ruleId,checkKey:'facts'},target:ref('draft'),reviewer:{itemId:'fact-check'},dimensions:['来源','事实']};
 const g=activateOfficial(f as any,f.doc([data,draft,review],{checks:[check],delivery:[ref('draft')]}));
 expect(g.checked.document?.entries).toHaveLength(3);expect(g.checked.document?.checks).toHaveLength(1);expect(g.count('agent_tasks')).toBe(1);
 const c=g.reserve('source'),coordinator=g.childFor(c.id,g.tester),source=g.publishKind(c.id,coordinator,'generic','out','合成事实：已确认普通资料仅3段');
 g.validation(c.id,coordinator,source.ref);expect(g.finish(c.id,coordinator).status).toBe('PASS');
 const a=g.reserve('draft'),author=g.childFor(a.id,g.author);const first=g.publishKind(a.id,author,'generic','out','来源当前资料；错误口径为4段');expect(first.markdown).toContain('4段');g.validation(a.id,author,first.ref);g.finish(a.id,author);
 expect(a.inputs.some(x=>x.kind==='artifact'&&x.artifact.versionId===source.ref.versionId)).toBe(true);
 const r=g.reserve('fact-check'),worker=g.childFor(r.id,g.reviewer),report=g.publishKind(r.id,worker,'review','report','独立确认来源及事实');
 g.validation(r.id,worker,report.ref);const original=g.submitCheck(r.id,worker,check,first.ref,report.ref,['PASS','FAIL']);g.finish(r.id,worker);
 expect(g.quality.refreshNode(g.runId,'draft').status).toBe('FAIL');expect(g.quality.deliveryReadiness(g.runId).ready).toBe(false);
 const next=g.attempts.reserveReattempt(g.source(g.actor),g.input('draft','根据当前原材料修订段数'),a.id,'business-rework'),writer=g.childFor(next.id,g.author,author),second=g.publishKind(next.id,writer,'generic','out','来源当前资料；正确口径为3段');
 expect(writer.taskId).toBe(author.taskId);expect(second.ref.digest).not.toBe(first.ref.digest);g.validation(next.id,writer,second.ref);g.finish(next.id,writer);
 const nr=g.attempts.reserveReattempt(g.source(g.actor),g.input('fact-check','仅复核准确新版'),r.id,'business-rework'),rw=g.childFor(nr.id,g.reviewer,worker),rr=g.publishKind(nr.id,rw,'review','report');
 g.validation(nr.id,rw,rr.ref);const accepted=g.submitCheck(nr.id,rw,check,second.ref,rr.ref,['PASS','PASS']);g.finish(nr.id,rw);
 expect(rw.taskId).toBe(worker.taskId);expect(g.quality.refreshNode(g.runId,'draft').status).toBe('PASS');expect(g.quality.deliveryReadiness(g.runId).ready).toBe(true);
 expect(g.quality.recordedReviewsForArtifact(g.runId,first.ref)[0].verdict).toBe('FAIL');expect(g.teams.getTeam({projectId:foreign.projectId,teamId:foreign.id})).toEqual(foreign);
 const official=officialPlanFixture(),otherPlan=official.submit(softwarePlan(official));expect(otherPlan.state).toBe('validated');expect(otherPlan.document?.checks).toHaveLength(4);expect(official.team.members).toHaveLength(6);
 record('B079-actual-custom-content-typed-plan',{custom:{team:team.id,members:team.members.map(m=>({id:m.id,roles:m.revision.config.roleKeys,name:m.revision.config.name})),plan:g.checked,source:source.ref,first:first.ref,oldReview:original.receipt,second:second.ref,review:accepted.receipt,readiness:g.quality.deliveryReadiness(g.runId)},official:{team:official.team.id,plan:otherPlan.id,checks:otherPlan.document?.checks},boundary:'both use actual same production core and separate private databases/project fixtures, custom facts/evidence synthetic human-authored benign local documents; no actual model, native execution, external publication'});
},20000);
