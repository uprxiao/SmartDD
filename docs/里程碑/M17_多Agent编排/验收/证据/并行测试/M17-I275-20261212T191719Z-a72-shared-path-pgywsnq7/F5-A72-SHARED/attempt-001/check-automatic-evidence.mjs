import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {root} from './scenario.mjs';
import {assertAutomaticReview} from './automatic-review.mjs';

const artifact={id:'version-A',attempt_id:'attempt-A',digest:'a'.repeat(64),git:{commitSha:'c'.repeat(40)}};
const a={id:'attempt-A',node_key:'first',agent_task_id:'task-A',agent_turn_id:'turn-A',native_session:'session-A',
 admission_id:'admission-A',source_task_id:'lead-task',source_run_id:'lead-run',source_turn_id:'lead-author-turn',member_id:'A'};
const b={id:'attempt-B',node_key:'review-first',ordinal:1,member_id:'B',...Object.fromEntries(Object.entries(a).filter(([k])=>k.startsWith('source_'))),
 admission_state:'released',agent_task_id:'task-B',agent_turn_id:'turn-B',native_turn_id:'native-turn-B',agent_run_id:'run-B',
 native_session:'session-B',binding_id:'binding-B',input_digest:'i',handoff_id:'handoff-B',request_key:'request-B',
 delegation_id:'delegation-B',agent_attempt_id:'m14-attempt-B',inputs_json:JSON.stringify([{kind:'artifact',artifact:{versionId:artifact.id,digest:artifact.digest}}])};
const input={authorNode:'first',reviewNode:'review-first',artifact,reviewerId:'B',reviewReceipt:{id:'review-receipt',attempt_id:b.id,target_version_id:artifact.id,target_digest:artifact.digest}};
const journal=[];
const event=(kind,causation_id,payload={})=>journal.push({id:'ledger-'+(journal.length+1),kind,seq:journal.length+1,authority:'host',causation_id,payload});
event('artifact-version-submitted',artifact.id);
event('software-verification-started','software-work',{input:{check:{kind:'author-self-test'},target:{versionId:artifact.id}},commit:artifact.git.commitSha});
event('software-verification-finished',journal[1].id,{status:'pass',report:{digest:'test-report'}});
event('member-admission-released',a.admission_id);
event('native-terminal-verified',a.id,{actualTurn:{turn_id:a.agent_turn_id,status:'completed'}});
event('actual-result-consumed','result-receipt-A',{resultReceiptId:'result-A'});
event('handoff-prepared',b.id,{handoffId:b.handoff_id});
event('host-review-registered',b.id,{authors:[a.id],handoffId:b.handoff_id,inputDigest:b.input_digest});
event('native-dispatch-intent',b.id,{requestKey:b.request_key,direct:false});
const valid={attempts:[a,b],journal,results:[{id:'result-A',attempt_id:a.id,task_id:a.agent_task_id,state:'consumed',consumer_receipt_id:'result-receipt-A'}],
 delegations:[{delegation_id:b.delegation_id,request_key:b.request_key,parent_task_id:a.source_task_id,parent_run_id:a.source_run_id,
  child_task_id:b.agent_task_id,agent_attempt_id:b.agent_attempt_id,child_turn_id:b.agent_turn_id,access:'read',managed:1,initiator:'host-review',original_parent_turn:a.source_turn_id}]};
assert.equal(assertAutomaticReview(valid,input).b.id,b.id);
const negative=[
 ['duplicate review attempt',value=>value.attempts.push({...b,id:'another'})],
 ['manual-only dispatch',value=>value.journal.splice(7,1)],
 ['missing authored V1',value=>value.journal.shift()],
 ['outdated reviewed version',value=>value.attempts[1].inputs_json='[{"kind":"artifact","artifact":{"versionId":"older"}}]'],
 ['unverified author check',value=>value.journal[2].payload.status='blocked'],
 ['before original terminal',value=>value.journal[4].seq=14],
 ['missing original result consumption',value=>value.results[0].state='received'],
 ['new lead turn substituted',value=>value.attempts[1].source_turn_id='new-result-notification'],
 ['incorrect original M14 task',value=>value.delegations[0].child_task_id='other-task'],
 ['manual M14 origin substituted',value=>value.delegations[0].initiator=null],
 ['wrong original M14 lead turn',value=>value.delegations[0].original_parent_turn='new-unrelated-turn'],
 ['write access beyond fixture',value=>value.delegations[0].access='write'],
 ['duplicate original handoff receipt',value=>value.journal.push({...value.journal[6],id:'another-handoff'})],
];
for(const [label,mutate] of negative){const bad=structuredClone(valid);mutate(bad);assert.throws(()=>assertAutomaticReview(bad,input),undefined,label);}
const report={scope:'Pure driver receipt-shape tests using synthetic input. No actual work run.',positive:1,rejected:negative.map(([label])=>label),startedApp:false,createdListener:false,readCredentials:false};
writeFileSync(join(root,'evidence/automatic-review-assertions.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify(report));
