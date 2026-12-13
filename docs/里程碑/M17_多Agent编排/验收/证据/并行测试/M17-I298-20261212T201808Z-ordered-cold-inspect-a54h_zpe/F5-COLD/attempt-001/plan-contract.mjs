import assert from 'node:assert/strict';
import {frozenGitPaths,frozenReviewerValidation} from '/private/tmp/willyou-a73-shared-path.l6ymtr50/scope.mjs';

const pairs=[['first','review-first','integrate-first','first-author','first-reviewer','AC1'],['second','review-second','integrate-second','second-author','second-reviewer','AC2']];
const names=pairs.flatMap(pair=>pair.slice(0,3));
const sorted=a=>[...a].sort();
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const ref=(node,output)=>node+'#'+output;
const from=r=>ref(r?.node?.itemId,r?.outputKey);

export function reviewContract(plan,{work,members}){
 const missing=[],acceptedVariants=[];
 const check=(ok,description)=>{if(!ok)missing.push(description);};
 check(plan?.requirement?.revisionId===work.current_revision_id&&plan?.requirement?.digest===work.requirement_digest,'exact confirmed requirement');
 check(Array.isArray(plan?.stages)&&plan.stages.length>0&&plan.stages.every(s=>Object.keys(s).sort().join(',')==='id,title'),'frozen stage structure');
 const tasks=plan?.entries??[];
 const by=new Map(tasks.map(task=>[task.id,task]));
 check(equal(sorted(tasks.map(task=>task.id)),sorted(names)),'exact six originally planned business roles');
 const parents=new Map(tasks.map(t=>[t.id,(t.dependsOn??[]).map(r=>r.itemId)]));
 function path(source,target,seen=new Set()){
  if(source===target||seen.has(target))return false;
  const next=new Set([...seen,target]);
  return (parents.get(target)??[]).some(child=>child===source||path(source,child,next));
 }
 for(const [child,refs] of parents)for(const parent of refs)check(by.has(parent)&&child!==parent&&!path(child,parent),'known acyclic edge '+parent+' -> '+child);
 const pathNeeds=(before,after)=>{
  check(path(before,after),before+' must precede '+after);
  if(path(before,after)&&!parents.get(after).includes(before))acceptedVariants.push(before+' → '+after+' is transitively enforced');
 };
 function currentInput(task,node,key,type){
  return (task.inputs??[]).some(inp=>inp.kind==='output'&&from(inp.source)===ref(node,key)&&inp.versionPolicy==='current'&&inp.artifactType===type);
 }
 function exactRole(task,role,criterion,review=false){
  if(!task){missing.push(role+' node missing');return null;}
  check(task.kind==='task'&&task.roleKey===role&&task.ownerInstanceId===members[role]?.id,task.id+' exact frozen original member ('+role+')');
  check(equal(task.methods,[]),task.id+' adds no unapproved methods');
  check(equal(task.acceptanceCriteriaIds,[criterion]),task.id+' mapped only to '+criterion);
  check((task.inputs??[]).some(i=>i.kind==='requirement'&&i.revisionId===work.current_revision_id&&i.digest===work.requirement_digest),task.id+' reads exact confirmed requirement');
  try{if(review)frozenReviewerValidation(task,criterion);else frozenGitPaths(task.access);}catch{missing.push(task.id+' precise approved path or executable reviewer document check');}
  check(typeof task.access?.policyRef==='string'&&task.access.policyRef.trim().length>0,task.id+' declared access policy');
  if(!review)check((task.validation??[]).some(v=>v.key==='self'&&!v.defer&&!v.documentCheck&&v.criterionIds.includes(criterion)),task.id+' frozen author/integration bundled Node recipe selector');
  for(const input of task.inputs??[]){
   if(input.kind!=='output')continue;
   const source=input.source?.node?.itemId;
   const output=by.get(source)?.outputs?.find(o=>o.key===input.source.outputKey);
   check(!!output&&output.artifactType===input.artifactType&&input.versionPolicy==='current'&&path(source,task.id),task.id+' only exact current typed predecessor input '+from(input.source));
  }
  return task;
 }
 function output(t,key,type,purposes){
  const outputs=t.outputs??[];
  check(outputs.length===1&&outputs[0].key===key&&outputs[0].artifactType===type&&outputs[0].template?.kind===type&&outputs[0].template.version===1&&purposes.includes(outputs[0].purpose),t.id+' '+key+' must be a v1 '+type+' output');
 }
 for(const [a,b,i,author,reviewer,ac] of pairs){
  const t=exactRole(by.get(a),author,ac),r=exactRole(by.get(b),reviewer,ac,true),s=exactRole(by.get(i),'integrator',ac);
  if(!t||!r||!s)continue;
  pathNeeds(a,b);pathNeeds(a,i);pathNeeds(b,i);
  output(t,'implementation','implementation',['deliverable','support']);
  output(r,'report','review',['review-evidence']);
  output(s,'integrated','implementation',['deliverable','support']);
  check(t.integration===undefined&&r.integration===undefined,a+' / '+b+' are author / reviewer only');
  check(currentInput(r,a,'implementation','implementation'),b+' reads exact current author output');
  check(currentInput(s,a,'implementation','implementation'),i+' reads exact current approved author output');
  check(s.integration?.outputKey==='integrated'&&equal((s.integration?.sources??[]).map(from),[ref(a,'implementation')]),i+' structural Git integration contract binds its exact current author source to integrated');
  const keys=(s.inputs??[]).filter(inp=>inp.kind==='output'&&by.get(inp.source.node.itemId)?.outputs?.find(o=>o.key===inp.source.outputKey)?.template?.kind==='implementation').map(inp=>from(inp.source));
  check(equal(keys,[ref(a,'implementation')]),i+' no unapproved Git source');
  const checks=(plan.checks??[]).filter(c=>c.reviewer?.itemId===b&&from(c.target)===ref(a,'implementation'));
  check(checks.length===1&&checks[0].binding?.kind==='member-review'&&checks[0].binding.authorInstanceId===t.ownerInstanceId&&
   checks[0].documentChecks===undefined&&equal(sorted(checks[0].dimensions.map(k=>({技术:'technical',业务:'business'}[k]??k))),['business','technical']),a+' exact two-dimension frozen independent review');
 }
 check(plan?.checks?.length===2,'only two required frozen review relations');
 pathNeeds('integrate-first','second');
 const second=by.get('second');
 if(second)check(currentInput(second,'integrate-first','integrated','implementation'),'second consumes the exact current first integrated implementation');
 const deliveries=(plan.delivery??[]).map(from);
 const allowed=pairs.flatMap(([a,_b,i])=>[ref(a,'implementation'),ref(i,'integrated')]);
 check(deliveries.includes('integrate-second#integrated')&&new Set(deliveries).size===deliveries.length&&deliveries.every(key=>allowed.includes(key)), 'final authoritative integrated delivery, and only same-work approved companion outputs');
 if(deliveries.length>1&&deliveries.includes('integrate-second#integrated'))acceptedVariants.push('Same-work approved companion outputs may accompany the final integrated delivery');
 return {missing:[...new Set(missing)],acceptedVariants:[...new Set(acceptedVariants)]};
}

export function requireRepairOnly(plan,original){
 const allowed=new Set(['integrate-first','integrate-second','second']);
 const previous=new Map(original.entries.map(entry=>[entry.id,entry]));
 assert.equal(plan.requirement.revisionId,original.requirement.revisionId);
 assert.equal(plan.requirement.digest,original.requirement.digest);
 for(const entry of plan.entries){
  const old=previous.get(entry.id);
  assert(old);
  assert.deepEqual([entry.ownerInstanceId,entry.roleKey,entry.acceptanceCriteriaIds],[old.ownerInstanceId,old.roleKey,old.acceptanceCriteriaIds]);
  if(!allowed.has(entry.id))assert.equal(entry.outputs[0].key,old.outputs[0].key);
 }
 return true;
}
