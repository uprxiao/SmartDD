import assert from 'node:assert/strict';
import {bodyFor,model,phases,spec,validateCatalog,sha,instruction,beta,root,asar,exe,fileHash} from './contract.mjs';
assert.equal(fileHash(asar),spec.asarSha256);assert.equal(fileHash(exe),spec.exeSha256);
const demo=spec.allowedOfficialCatalog.map((v,i)=>({id:v.id,revisionId:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),name:v.name,description:v.description,roleKeys:v.roleKeys}));
assert.deepEqual(validateCatalog(demo),demo);
assert.throws(()=>validateCatalog(demo.slice(1)));assert.throws(()=>validateCatalog(demo.map((x,i)=>i===0?{...x,extra:'synthetic-not-in-approved-fields'}:x)));
assert.throws(()=>validateCatalog(demo.map((x,i)=>i===0?{...x,description:'different synthetic summary'}:x)));
const rows=phases.map(p=>{const body=bodyFor(p,p.kind==='team'?demo:null);assert.equal(body.model,model);if(p.kind!=='connectivity'){assert(!('tools' in body)&&body.stream===false);const req=JSON.parse(body.messages[0].content);assert.equal(req.description,p.prompt);assert.equal(body.system,instruction(p.kind));assert.equal(JSON.parse(body.system.split('必须符合以下 JSON Schema：')[1]).additionalProperties,false);}return {id:p.id,bodySha256:p.kind==='team'?null:sha(JSON.stringify(body)),teamBodyFrozenAtActualUI:false};});
console.log(JSON.stringify({schema:1,source:spec.sourceManifestSha256,asar:spec.asarSha256,exe:spec.exeSha256,phases:rows,exactSixCatalogGuard:true,probeOnlyInertWyPing:true,betaSha256:sha(beta),noProviderIssued:true},null,2));
