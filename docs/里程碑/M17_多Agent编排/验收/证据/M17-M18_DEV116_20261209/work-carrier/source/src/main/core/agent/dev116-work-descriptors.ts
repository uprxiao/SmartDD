/** Offline-only deterministic descriptor projection from the actual frozen
 * BotHostTools.list managed branch. The branch predicate below is a static
 * fixture, never an actual role/proof/run or permission. No tools called. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {BotHostTools,managedHostToolNames} from '../bots/host-tools';
import {canonicalJson} from '../applications/manifest';
import type {RunContext} from '../applications/run-registry';
const taskId='dev116-static-descriptor-only';
const noEffect=()=>{throw Error('offline descriptor fixture has no effects');};
const host=new BotHostTools({
 actors:{isManagedTask:(id:string)=>id===taskId},
 delegations:{list:noEffect},
} as unknown as ConstructorParameters<typeof BotHostTools>[0]);
const context={run:{taskId}} as unknown as RunContext;
const tools=host.list(context);
assert.deepEqual(tools.map(t=>t.name),managedHostToolNames);
assert.equal(tools.length,25);
const sha=(value:string)=>createHash('sha256').update(value).digest('hex');
const facts=tools.map(t=>({
 name:t.name,descriptionDigest:sha(t.description),inputSchemaDigest:sha(canonicalJson(t.inputSchema)),
 outputSchemaDigest:sha(canonicalJson(t.outputSchema)),annotationsDigest:sha(canonicalJson(t.annotations)),
 contractMajor:t.contractMajor
}));
console.log(JSON.stringify({schema:1,scope:'frozen-production-managed-branch-description-only',actualRuntimeAuthority:false,
 catalogDigest:sha(canonicalJson(facts)),tools:facts},null,2));
