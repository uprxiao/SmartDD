import {randomUUID} from 'node:crypto';
import {expect,test} from 'vitest';
import {botPlanDocumentSchema} from '@frozen/shared/bot-plan';
import {botTeamRulesSchema} from '@frozen/shared/bot-config';
import {validateBotPlan} from '@frozen/main/core/bots/plan-validation';
import {NativeDocumentWorkRuntime} from '@frozen/main/core/bots/native-document-work';
import {observeDocumentText} from '@frozen/main/core/bots/document-evidence-authority';
import {renderArtifact} from '@frozen/main/core/bots/work-markdown';
import {requirements,roleKeys,nodes,baseMarker,requiredMarker,knownControlPlan,checkActualPlan,specDigest} from './scenario.mjs';

const ids=Object.fromEntries(Object.keys(roleKeys).map(k=>[k,randomUUID()]));
const requirementsInput=requirements();
const attachment={name:requirementsInput.attachments[0].name,id:randomUUID(),content:{id:randomUUID(),digest:specDigest}};
const req={...requirementsInput,id:randomUUID(),digest:'1'.repeat(64),attachments:[attachment],workTypeId:null};
const draft=knownControlPlan(ids,req,attachment);
const rules=botTeamRulesSchema.parse({ordinaryBugReview:{kind:'default-skip'},rules:[]});
const team={members:Object.entries(roleKeys).map(([k,role])=>({id:ids[k],state:'active',revision:{config:{roleKeys:[role],skills:[]},
  review:k==='A'?{kind:'required',reviewerInstanceId:ids.B}:{kind:'none'}}})),ruleRevision:{rules}};
const ctx={requirement:req,team};
const picker=new NativeDocumentWorkRuntime({} as never) as unknown as {supportedPlan:(doc:unknown,rules:unknown,frozen:boolean)=>unknown[]};
const acceptable=(doc:unknown)=>validateBotPlan(botPlanDocumentSchema.parse(doc),ctx as never).diagnostics;

test('actual A75 accepts the document plan with the existing role, confirmation and precise current reference',()=>{
  const plan=botPlanDocumentSchema.parse(draft);
  expect(acceptable(plan)).toEqual([]);
  expect(picker.supportedPlan(plan,rules,false)).toEqual([]);
  expect(picker.supportedPlan(plan,rules,true)).toEqual([]);
  expect(checkActualPlan(plan,draft)).toBe(true);
});

test('a valid V1 has genuine business omission while V2 completes it, and rejects a weakened new trajectory',()=>{
  const semantic=botPlanDocumentSchema.parse(draft);
  const render=(result:string)=>{
    const doc=renderArtifact('generic',{}, {goal:'安全的模拟交接',result,evidence:'冻结纸面输入',limits:'本次本地合成业务'});
    return {template:doc.template as never,markdown:doc.bytes.toString('utf8')};
  };
  const business=semantic.checks[0].documentChecks!.find(c=>c.dimension==='业务')!.check;
  const technical=semantic.checks[0].documentChecks!.find(c=>c.dimension==='技术')!.check;
  expect(observeDocumentText(render(baseMarker),technical).status).toBe('pass');
  expect(observeDocumentText(render(baseMarker),business).status).toBe('fail');
  expect(observeDocumentText(render(baseMarker+'\n'+requiredMarker),business).status).toBe('pass');
  const weak=structuredClone(draft);
  weak.entries.find(x=>x.id===nodes.B)!.inputs.pop();
  expect(acceptable(weak).map(x=>x.code)).toContain('check-input');
  expect(()=>checkActualPlan(weak,draft)).toThrow();
  const off=structuredClone(draft);
  off.checks[0].documentChecks[1].check.text=baseMarker;
  expect(()=>checkActualPlan(off,draft)).toThrow();
});
