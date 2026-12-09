import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {root,bodyFor,phases,spec,validateCatalog,sha,model,authority,read} from './contract.mjs';
import {adjacentPlan,assertClosedSelect,verifyAdjacent,verifiedAudit,readClosedSelect,beginClosedSelectAudit} from './keyboard-select.mjs';
import {expression} from './geometry.mjs';
const results=[];
function yes(n,f){f();results.push({name:n,passed:true});}
function no(n,f){assert.throws(f);results.push({name:n,passed:true,rejected:true});}
const demo=spec.allowedOfficialCatalog.map((v,i)=>({...v,revisionId:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0')}));
 // Actual catalog insertion order is id,revisionId,name,description,roleKeys; keys/order sent only after real current witness.
const canonicalDemo=demo.map(({id,revisionId,name,description,roleKeys})=>({id,revisionId,name,description,roleKeys}));
yes('exact six summaries accepted locally',()=>assert.deepEqual(validateCatalog(canonicalDemo),canonicalDemo));
for(const key of ['soul','scope','sop','method','skills','secret','projectId','additionalField']){
 no('no unapproved catalog field '+key,()=>validateCatalog(canonicalDemo.map((x,i)=>i===0?{...x,[key]:'synthetic unapproved'}:x)));
}
no('missing official template',()=>validateCatalog(canonicalDemo.slice(1)));
no('duplicate template id',()=>validateCatalog(canonicalDemo.map((x,i)=>i===1?{...x,id:canonicalDemo[0].id}:x)));
no('duplicate revision id',()=>validateCatalog(canonicalDemo.map((x,i)=>i===1?{...x,revisionId:canonicalDemo[0].revisionId}:x)));
no('wrong summary',()=>validateCatalog(canonicalDemo.map((x,i)=>i===0?{...x,description:'altered fixture'}:x)));
no('wrong role label',()=>validateCatalog(canonicalDemo.map((x,i)=>i===0?{...x,roleKeys:['wrong']}:x)));
no('unknown source id',()=>validateCatalog(canonicalDemo.map((x,i)=>i===0?{...x,id:'11111111-1111-1111-1111-111111111111'}:x)));
no('bot cannot carry catalog',()=>bodyFor(phases[2],canonicalDemo));
no('connectivity cannot carry catalog',()=>bodyFor(phases[0],canonicalDemo));
no('team must carry exact six',()=>bodyFor(phases[1],null));
const old=JSON.parse(fs.readFileSync(root+'/original/guard-preflight.json','utf8')),newPlan=read('guard-preflight.json');
yes('same exact non-team external body hashes as old real plan',()=>{
 for(let i of [0,2,3])assert.equal(old.phases[i].bodySha256,newPlan.phases[i].bodySha256);
 assert.equal(newPlan.betaSha256,old.betaSha256);
});
yes('team body only prompt plus exact approved five fields; no tools',()=>{
 const b=bodyFor(phases[1],canonicalDemo),u=JSON.parse(b.messages[0].content);
 assert.equal(b.model,model);assert.equal(b.stream,false);assert(!('tools' in b));assert.deepEqual(Object.keys(u),['description','availableTemplates']);
 assert.deepEqual(u.availableTemplates,canonicalDemo);assert(u.availableTemplates.every(x=>Object.keys(x).sort().join(',')==='description,id,name,revisionId,roleKeys'));
});
const {normalizeCandidate,currentDraftSchemas}=createRequire(import.meta.url)('./candidate-validation.cjs');
yes('current compiled production schemas equal original bytes',()=>assert.deepEqual(currentDraftSchemas,read('draft-schemas.json')));
const good={name:'Synthetic',description:'Synthetic paper only',soul:'Read fictional item',scope:'Local paper only',sop:'Check list',roleKeys:['editor']};
yes('actual production schema accepts synthetic harmless shape',()=>assert(normalizeCandidate('bot',good).ok));
yes('extra authority field rejected by actual schema',()=>assert(!normalizeCandidate('bot',{...good,profileId:'unapproved'}).ok));
yes('malformed team projection rejected',()=>assert(!normalizeCandidate('team',{name:'x',description:'x',templateIds:['not-id'],leadTemplateId:null,missingRoles:[]}).ok));
const closed={found:true,tag:'SELECT',supported:true,open:false,anyOpen:false,visible:true,disabled:false,multiple:false,size:0,active:true,value:'one',options:[{value:'one',label:'1',disabled:false},{value:'disabled',label:'2',disabled:true},{value:'three',label:'3',disabled:false}]};
yes('one real adjacent arrow chooses next enabled option',()=>assert.deepEqual(adjacentPlan(closed,'three'),{key:'ArrowDown',expected:'three'}));
yes('reverse direction is one adjacent enabled option',()=>assert.deepEqual(adjacentPlan({...closed,value:'three'},'one'),{key:'ArrowUp',expected:'one'}));
for(const [k,v] of [['open',true],['anyOpen',true],['supported',false],['multiple',true],['disabled',true],['visible',false],['size',2],['value','missing']]){
 no('stop closed-select predicate '+k,()=>adjacentPlan({...closed,[k]:v},'three'));
}
no('desired disabled',()=>adjacentPlan(closed,'disabled'));
no('duplicate option identity',()=>adjacentPlan({...closed,options:[...closed.options,closed.options[0]]},'three'));
const next=adjacentPlan(closed,'three');
yes('exact closed observed adjacent value',()=>assert(verifyAdjacent(closed,next,{...closed,value:'three'})));
no('unchanged value not proof or retry',()=>verifyAdjacent(closed,next,closed));
no('focus lost during key',()=>verifyAdjacent(closed,next,{...closed,value:'three',active:false}));
no('option set drift',()=>verifyAdjacent(closed,next,{...closed,value:'three',options:[...closed.options,{value:'other',label:'4',disabled:false}]}));
no('popup seen after key',()=>verifyAdjacent(closed,next,{...closed,value:'three',open:true}));
const audit={supported:true,seenOpen:false,stopped:true,samples:4,events:[{type:'change',onTarget:true,trusted:true,openAtEvent:false}]};
yes('actual observed-trusted event predicate for one step',()=>assert(verifiedAudit(audit,1).noOpenObserved));
no('untrusted synthetic change cannot become proof',()=>verifiedAudit({...audit,events:[{...audit.events[0],trusted:false}]},1));
no('no trusted change',()=>verifiedAudit({...audit,events:[]},1));
no('any open sample denied',()=>verifiedAudit({...audit,seenOpen:true},1));
no('open at event denied',()=>verifiedAudit({...audit,events:[{...audit.events[0],openAtEvent:true}]},1));
no('observer unknown denied',()=>verifiedAudit({...audit,supported:false},1));
yes('serialized actual read-only renderer expressions compile',()=>{
 const d={selector:'select',label:'Synthetic'};
 new Function('return '+expression(readClosedSelect,d));new Function('return '+expression(beginClosedSelectAudit,d));
});
yes('static no prohibited DOM mutation in renderer route',()=>{
 const t=fs.readFileSync(root+'/keyboard-select.mjs','utf8');
 const noComments=t.replace(/\/\*[^]*?\*\//g,'').replace(/\/\/[^\n]*/g,'');
 assert(!/\.value\s*=(?!=)|\.focus\(|\.dispatchEvent\(|\.click\(/.test(noComments));
 assert(noComments.includes("Input.dispatchKeyEvent"));
});
const report={schema:1,scope:'offline exact body/source/schema and closed-renderer route predicate/lexical checks; no actual app/popup/CDP/network/model',allPassed:true,count:results.length,results,externalIssued:0};
fs.writeFileSync(root+'/archive/static-negative-tests.json',JSON.stringify(report,null,2)+'\n',{mode:0o600});
console.log(results.length,'strict offline checks passed');
