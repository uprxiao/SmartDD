import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync} from 'node:fs';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {userInfo} from 'node:os';
export const root=realpathSync(dirname(fileURLToPath(import.meta.url)));
const shared='/private/tmp/willyou-dev116-native-batch.iBtfBR';
const prep=root===join(shared,'draft-batch-prep'),mode=/^draft-(preflight|live)-[A-Za-z0-9-]+$/.exec(root.slice(shared.length+1));
assert(prep||root.startsWith(shared+'/')&&!!mode&&dirname(root)===shared);
export const rootMode=prep?'prep':mode[1],systemHome=realpathSync(userInfo().homedir);
assert.equal(systemHome,'/Users/liubu'); // genuine OS HOME only; never scan/read its auth data
const base='/private/tmp/willyou-bot-development.g3HVpS';
assert.equal(realpathSync(base),base);
export const source=join(base,'DEV113-source'),manifest=join(base,'DEV113-source-manifest.json'),appPath=join(base,'DEV113-release/mac-arm64/WillYou.app'),asar=join(appPath,'Contents/Resources/app.asar'),exe=join(appPath,'Contents/MacOS/WillYou');
export const sha=v=>createHash('sha256').update(v).digest('hex'),fileHash=p=>sha(readFileSync(p)),read=n=>JSON.parse(readFileSync(join(root,n),'utf8'));
export const spec=read('base-contract.json'),model=spec.model,phases=spec.phases;
assert.equal(spec.sourceManifestSha256,'e0f093444a54fd90f6e0783cc7897e7268187c0f3d5933eae837f7d7fa44b2db');assert.equal(fileHash(manifest),spec.sourceManifestSha256);
assert.equal(spec.asarSha256,'edabe366869ecf6540cdb468a18de432e24c46c717565a418eb6d8691612c665');assert.equal(spec.exeSha256,'33f2c6b2739a3650fae0551958d90f78ef329b154eddcec63eb20b2798bde36a');
assert.equal(spec.hostContract,'3d5a210bfb2f8585d53c1f2d1dfe803635f8d0efe1c373e9e908e6f22c7bac9d');
assert.equal(sha(JSON.stringify({authorization:spec.authorization,allowedOfficialCatalog:spec.allowedOfficialCatalog,phases:spec.phases})),'4ef05d2f79a424a3947e7c5cd6e1a5f02577fcde25283fe5cb9131f4fb7ab566');
assert.equal(model,'claude-opus-5-5');assert.equal(spec.upstream,'https://rjmodel.rjupc.com/v1/messages');
assert.deepEqual(phases.map(p=>[p.id,p.kind]),[['connectivity','connectivity'],['B010-team-cancel','team'],['B003-bot-cancel','bot'],['B003-bot-adopt','bot']]);assert(new Set(phases.slice(1).map(p=>p.prompt)).size===3);
assert(Object.keys(spec.sourcePins).length===9);for(const [p,h] of Object.entries(spec.sourcePins)){assert(!p.includes('..')&&p.startsWith('src/'));assert.equal(fileHash(join(source,p)),h);}
assert(Object.keys(spec.supplementalSourcePins).length===5);for(const [p,h] of Object.entries(spec.supplementalSourcePins)){assert(!p.includes('..')&&(p.startsWith('src/')||p==='scripts/lib/electron-harness.mjs'));assert.equal(fileHash(join(source,p)),h);}
export const schemas=read('draft-schemas.json');
const src=readFileSync(join(source,'src/main/core/bots/draft-service.ts'),'utf8');
const rule=src.match(/^const promptRule='([^']+)';$/m)?.[1],branches=src.match(/const instruction=promptRule\+\(d\.kind==='bot'\?'([^']+)':\s*'([^']+)'\)\+\s*'([^']+)'\+draftSchemas\[d\.kind\]/);
assert(rule&&branches);
export const instruction=kind=>{assert(['bot','team'].includes(kind));return rule+branches[kind==='bot'?1:2]+branches[3]+schemas[kind];};
const client=readFileSync(join(source,'src/main/core/ai/provider-client.ts'),'utf8');export const beta=client.match(/^export const CLAUDE_PROTOCOL_BETAS = '([^']+)';$/m)?.[1];assert(beta);
const fields=['description','id','name','revisionId','roleKeys'],uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const official=new Map(spec.allowedOfficialCatalog.map(v=>[v.id,v]));assert.equal(official.size,6);assert.deepEqual([...official.values()].map(v=>v.name).sort(),['主架构师','产品经理','测试工程师（QA）','独立架构师','研发工程师','研发经理'].sort());
export function validateCatalog(catalog){
 assert(Array.isArray(catalog)&&catalog.length===6);assert.equal(new Set(catalog.map(t=>t.id)).size,6);assert.equal(new Set(catalog.map(t=>t.revisionId)).size,6);
 for(const item of catalog){assert(item&&typeof item==='object'&&!Array.isArray(item));assert.deepEqual(Object.keys(item).sort(),fields);assert(uuid.test(item.id)&&uuid.test(item.revisionId));const expected=official.get(item.id);assert(expected);assert.deepEqual({id:item.id,name:item.name,description:item.description,roleKeys:item.roleKeys},expected);}
 return catalog;
}
export function bodyFor(phase,catalog){
 if(phase.kind==='connectivity'){assert(catalog==null);return {model,max_tokens:4096,stream:true,thinking:{type:'adaptive',display:'updates'},messages:[{role:'user',content:'Call the wy_ping tool exactly once.'}],tools:[{name:'wy_ping',description:'Synthetic connectivity check.',input_schema:{type:'object',properties:{},additionalProperties:false}}],tool_choice:{type:'auto'}};}
 assert(phases.includes(phase));const payload={description:phase.prompt};
 if(phase.kind==='team')payload.availableTemplates=validateCatalog(catalog);else assert(catalog==null);
 return {model,system:instruction(phase.kind),messages:[{role:'user',content:JSON.stringify(payload)}],max_tokens:4096,stream:false};
}
export function authority(index,catalog,appIdentity){
 const phase=phases[index];assert(phase);
 return {schema:1,index,phase:phase.id,model,sourceManifestSha256:spec.sourceManifestSha256,hostContract:spec.hostContract,asarSha256:spec.asarSha256,exeSha256:spec.exeSha256,bodySha256:sha(JSON.stringify(bodyFor(phase,catalog))),catalogSha256:catalog?sha(JSON.stringify(catalog)):null,catalog:catalog??null,appIdentity};
}
