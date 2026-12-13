import assert from 'node:assert/strict';
import { readFileSync,writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'vitest';
import {botPlanDocumentSchema} from '@shared/bot-plan';
import {validateBotPlan} from '@main/core/bots/plan-validation';
const bytes=readFileSync('../inputs-original.json');
assert.equal(createHash('sha256').update(bytes).digest('hex'),'6ecc8d8b157ff01d6cda63fe438d4c9a3087db3784938fb848cab70a56c80957');
const {cases,context}=JSON.parse(bytes.toString());
test('original actual unordered proposal remains rejected at the same two write paths',()=>{
 const c=cases[0];
 const d=botPlanDocumentSchema.parse(c.input);
 const {diagnostics}=validateBotPlan(d,context);
 writeFileSync('../actual-overlap.json',JSON.stringify({id:c.id,diagnostics},null,2)+'\n',{flag:'wx'});
 assert.deepEqual(diagnostics,c.expected);
 assert(diagnostics.some(x=>x.code==='write-overlap'&&x.path==='entries.1.access.paths'));
});
test('original actual out-of-range output is still refused before dispatch',()=>{
 const c=cases[1];
 const out=botPlanDocumentSchema.safeParse(c.input);
 assert(!out.success);
 const diagnostics=out.error.issues.map(issue=>({code:'schema-invalid',path:issue.path.map(String).join('.'),message:issue.message}));
 writeFileSync('../actual-scope.json',JSON.stringify({id:c.id,diagnostics},null,2)+'\n',{flag:'wx'});
 assert.deepEqual(diagnostics,c.expected);
 assert.equal(diagnostics[0].path,'entries.0.access.paths.0.path');
});
