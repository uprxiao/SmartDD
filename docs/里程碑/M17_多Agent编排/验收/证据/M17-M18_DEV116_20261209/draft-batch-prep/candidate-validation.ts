import {z} from '/Users/liubu/hx/4.uprxiao/SmartDD/node_modules/zod';
import {botDraftCandidateSchema,botTeamDraftCandidateSchema} from '/private/tmp/willyou-bot-development.g3HVpS/DEV113-source/src/shared/bot-draft';
export function normalizeCandidate(kind:'bot'|'team',value:unknown){
  if(kind!=='bot'&&kind!=='team')return {ok:false};
  const checked=(kind==='bot'?botDraftCandidateSchema:botTeamDraftCandidateSchema).safeParse(value);
  return checked.success?{ok:true,value:checked.data}:{ok:false};
}
export const currentDraftSchemas={bot:JSON.stringify(z.toJSONSchema(botDraftCandidateSchema)),team:JSON.stringify(z.toJSONSchema(botTeamDraftCandidateSchema))};
