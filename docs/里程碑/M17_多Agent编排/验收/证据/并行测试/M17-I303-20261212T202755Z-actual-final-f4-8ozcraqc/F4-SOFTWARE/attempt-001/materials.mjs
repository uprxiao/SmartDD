import assert from 'node:assert/strict';
import {lstatSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {criteria,model,caseBlock} from './scenario.mjs';
const root='/private/tmp/willyou-actual-final-f4.8ozcraqc';
assert.equal(realpathSync(root),root);
assert.equal(lstatSync(root).mode&0o777,0o700);
const {teamRules,plan,verification}=model();
for(const [name,value] of Object.entries({'plan.shape-only.json':plan,'team-rules.shape-only.json':teamRules,'confirmation-recipe.example.json':verification,
  'acceptance-criteria.json':criteria})) {
  writeFileSync(join(root,'proof',name),JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});
}
writeFileSync(join(root,'proof','independent-case-block.example.md'),caseBlock+'\n',{mode:0o600,flag:'wx'});
