/** Precommitted *local fixture* responses. No AI/model is invoked. Source
 * metadata in the real App identifies the local configured model label only. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {model,phases,sha} from './contract.mjs';
const rq=createRequire(import.meta.url),{normalizeCandidate,currentDraftSchemas}=rq('./candidate-validation.cjs');
export const candidateFixtures=Object.freeze({
 'B010-team-cancel':{name:'本机合成纸质资料小组',description:'仅本机固定合成草稿，准确缺少两种现有角色。',templateIds:[],leadTemplateId:null,missingRoles:['纸质版次核对员','纸质索引编目员']},
 'B003-bot-cancel':{name:'DEV107 书单编号校对员',description:'仅本机固定合成：检查虚构书单编号与重复项。',soul:'本机合成书单编号校对员。',scope:'仅自造编号，不访问系统、账户或外部资料。',sop:'核对虚构编号与重复项并记录，不执行任务。',roleKeys:['editor']},
 'B003-bot-adopt':{name:'DEV107 邮票索引员',description:'仅本机固定合成：对虚构邮票编号分组及标记缺项。',soul:'本机合成邮票索引员。',scope:'仅自造邮票编号，不访问系统、账户或外部资料。',sop:'按虚构编号分组，标记缺项并记录，不执行任务。',roleKeys:['editor']}
});
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,sorted(x)])):v;
export const canonical=v=>sha(JSON.stringify(sorted(v)));
export function localReply(phase){
 assert(phases.includes(phase));
 if(phase.kind==='connectivity'){
  const events=[{type:'message_start',message:{id:'msg_local_fixture_ping',type:'message',role:'assistant',content:[],model,stop_reason:null,stop_sequence:null,usage:{input_tokens:1,output_tokens:1}}},{type:'content_block_start',index:0,content_block:{type:'tool_use',id:'toolu_local_fixture_ping',name:'wy_ping',input:{}}},{type:'content_block_stop',index:0},{type:'message_delta',delta:{stop_reason:'tool_use',stop_sequence:null},usage:{output_tokens:1}},{type:'message_stop'}];
  return {media:'text/event-stream',body:events.map(e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join(''),facts:{syntheticLocalOnly:true,actualUpstreamModel:false}};
 }
 const candidate=candidateFixtures[phase.id],checked=normalizeCandidate(phase.kind,candidate);assert(checked.ok);
 const text=JSON.stringify(candidate),norm=canonical(checked.value),raw=canonical(candidate);
 assert(raw===norm);
 const body=JSON.stringify({id:'msg_local_fixed_'+phase.id,type:'message',role:'assistant',model,content:[{type:'text',text}],stop_reason:'end_turn',stop_sequence:null,usage:{input_tokens:1,output_tokens:1}});
 return {media:'application/json',body,facts:{syntheticLocalOnly:true,actualUpstreamModel:false,actualModel:model,stopReason:'end_turn',contentTypes:['text'],finalTextSha256:sha(text),finalTextBytes:Buffer.byteLength(text),candidateSha256:sha(JSON.stringify(candidate)),rawCandidateCanonicalSha256:raw,normalizedCandidateCanonicalSha256:norm,productionSchemaProjectionValid:true,normalizationDiffers:false}};
}
export {currentDraftSchemas};
