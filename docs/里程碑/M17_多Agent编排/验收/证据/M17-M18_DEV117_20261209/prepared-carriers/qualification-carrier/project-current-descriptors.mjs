/** Independent exact source-to-observed-native descriptor crosscheck. Only
 * prior explicitly allowed local synthetic tools array is selected in memory.
 * No prompt, system metadata, device, token or raw body is written/read out. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {sha,digest,same,probeTools} from './qualification-policy.mjs';
const P=path.dirname(fileURLToPath(import.meta.url)),rq=createRequire(import.meta.url);
const R='/private/tmp/willyou-bot-development.g3HVpS/DEV116-source';
const PRIOR='/private/tmp/willyou-dev116-native-batch.iBtfBR/preflight-app-qualification/private-native-2.json';
const F='c94668c90723f562ef1efd5798e5e1b0e8b9b624465b1fe5d55d15c68a9ce9fa';
const source=rq(path.join(P,'descriptor-source.cjs'));
const prior=JSON.parse(fs.readFileSync(path.join(P,'prior/approved-probe-contract.json'),'utf8'));
assert(sha(fs.readFileSync(path.join(P,'prior/approved-probe-contract.json')))==='5d41b7e47fa370c7939cb81078f33cc330749fa854709bad12f36eb386c5c5ee');
assert.equal(sha(fs.readFileSync(R+'-manifest.json')),F);
const normalize=tools=>tools.map(({cache_control,...t})=>t).sort((a,b)=>a.name.localeCompare(b.name));
function selectExactPriorTools(){
 const s=fs.lstatSync(PRIOR);assert(s.isFile()&&!s.isSymbolicLink()&&!(s.mode&0o077)&&s.uid===process.getuid()&&s.size<=256*1024&&fs.realpathSync(PRIOR)===PRIOR);
 const selected=JSON.parse(fs.readFileSync(PRIOR,'utf8')).tools;
 assert(Array.isArray(selected)&&selected.length===3);
 // This is the only old raw-field selection. No object outside tools is kept.
 assert.deepEqual(selected.map(t=>t.name),probeTools);
 assert(selected.every(t=>same(Object.keys(t).sort(),['description','input_schema','name'])));
 assert.equal(digest(normalize(selected)),prior.toolsDigest);
 return selected;
}
const old=selectExactPriorTools(),transformed=structuredClone(old);
const sub=transformed.find(t=>t.name==='mcp__wy_native_probe__wy_work_submit_fixture');
assert.deepEqual(sub.input_schema.properties.delta,{type:'integer'});
assert.deepEqual(sub.input_schema.properties.verdict,{enum:['match','mismatch']});
sub.input_schema.properties.delta.description=source.nativeProbeDeltaRule;
sub.input_schema.properties.verdict.description=source.nativeProbeVerdictRule;
assert(source.nativeProbeDeltaRule==='Signed delta is observed count minus expected count (observed - expected). Keep the sign.'&&source.nativeProbeVerdictRule==='Use match exactly when the observed count equals the expected count; otherwise use mismatch.');
// Actual production MCP stdio tools/list only; never tools/call, no listener,
// no arbitrary transport. The sentinel port/token are fixed offline values.
const child=spawnSync(process.execPath,['-e',source.nativeProbeMcpSource],{
 env:{HOME:path.join(P,'offline-home'),TMPDIR:path.join(P,'offline-tmp'),PATH:'/usr/bin:/bin',WY_NATIVE_PROBE_PORT:'1',WY_NATIVE_PROBE_TOKEN:'synthetic-list-only'},
 input:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})+'\n',encoding:'utf8',timeout:5000,maxBuffer:256*1024});
assert(!child.error&&child.status===0&&child.signal===null&&child.stderr==='');
const reply=JSON.parse(child.stdout);
assert.equal(reply.id,1);assert.deepEqual(Object.keys(reply.result),['tools']);
const actual=reply.result.tools.map(t=>({name:'mcp__wy_native_probe__'+t.name,description:t.description,input_schema:t.inputSchema}));
assert.deepEqual(actual.map(t=>t.name),probeTools);
assert.deepEqual(actual,transformed);
assert.notEqual(digest(normalize(actual)),prior.toolsDigest);
const markdown=source.nativeProbeInventoryMarkdown('inventory-v1',5,'count-v1');
assert(markdown.includes(source.nativeProbeDeltaRule)&&markdown.includes(source.nativeProbeVerdictRule)&&markdown.includes('Expected count: 5')&&!markdown.includes('Observed count: 3')&&!markdown.includes('delta: -2'));
assert.deepEqual(source.nativeProbeExpectedVerdict(5,3),{delta:-2,verdict:'mismatch'});
assert.deepEqual(source.nativeProbeExpectedVerdict(4,4),{delta:0,verdict:'match'});
assert.deepEqual(source.nativeProbeExpectedVerdict(7,8),{delta:1,verdict:'mismatch'});
const report={schema:1,sourceManifestSha256:F,sourceFiles:['native-probe-contract.ts','native-probe-mcp.ts','native-profile-probe.ts'].map(name=>({path:'src/main/core/bots/'+name,sha256:sha(fs.readFileSync(path.join(R,'src/main/core/bots',name)))})),priorToolsDigest:prior.toolsDigest,
 expectedToolsDigest:digest(normalize(actual)),selectedActualPriorToolCount:3,actualNewMcpDescriptorCount:actual.length,actualNewMcpListExit:child.status,
 exactOnlyChangedProperties:[{path:'wy_work_submit_fixture.input_schema.properties.delta.description',value:source.nativeProbeDeltaRule},{path:'wy_work_submit_fixture.input_schema.properties.verdict.description',value:source.nativeProbeVerdictRule}],
 unchangedAllOtherDescriptorBytes:true,actualProductionArithmeticNegativeEqualPositive:true,actualNewMarkdownNoAnswerLeak:true,
 descriptors:actual.map(t=>({name:t.name,sha256:digest(t),inputSchemaSha256:digest(t.input_schema)})),
 offlineOnly:true,actualApp:false,actualNativeModel:false,toolCalls:0,externalRequests:0,noRawPriorBodyRetained:true,liveQualified:false};
const out=path.join(P,'expected-current-descriptors.json');fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
console.log(report.expectedToolsDigest,sha(fs.readFileSync(out)));
