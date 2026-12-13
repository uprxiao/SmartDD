import {createHash} from 'node:crypto';
import MarkdownIt from 'markdown-it';
import {z} from 'zod';
import {botDigestSchema,botInstanceIdSchema} from '@shared/bot-config';
import {botArtifactRefSchema,botEvidenceIdSchema,botReviewReceiptIdSchema} from '@shared/bot-execution';
import type {BotArtifactView} from './artifact-repository';
import {readArtifactSection} from './work-markdown';
import {botCanonicalDigest} from './content-store';
import {nodeVerificationCasesSchema} from './software-test-runner';

type Cases=z.infer<typeof nodeVerificationCasesSchema>;
const manifestSchema=z.object({schema:z.literal('willyou-software-cases/v1'),cases:nodeVerificationCasesSchema}).strict();
const markdown=new MarkdownIt('commonmark');
const tag='willyou-software-cases';
const coverageReview=z.object({receiptId:botReviewReceiptIdSchema,memberId:botInstanceIdSchema,evidenceIds:z.array(botEvidenceIdSchema).min(1)}).strict();
type CoveredInput={artifact:Pick<BotArtifactView,'ref'|'markdown'>;reviews:readonly z.input<typeof coverageReview>[]};
export const softwareCaseCoverageSchema=z.array(z.object({
  artifact:botArtifactRefSchema,sectionDigest:botDigestSchema,cases:z.array(z.string().min(1).max(128)).min(1).max(32),
  reviews:z.array(coverageReview).min(1),
}).strict()).max(256);

/** Parse the exact independently covered bytes. A fixed recipe must still match every assertion. */
export function readCoveredSoftwareCases(covered:readonly CoveredInput[],recipe?:Cases){
  const reviewed=new Map<string,Cases[number]>();
  const bindings=covered.map(({artifact,reviews})=>{
    const section=readArtifactSection('test-cases',artifact.markdown,'cases');
    const blocks=section?markdown.parse(section,{}).filter(token=>token.type==='fence'&&token.info.trim()===tag):[];
    const block=blocks[0];
    const lines=section?.split('\n');
    if(!section||blocks.length!==1||block.level!==0||!block.map||
      lines?.[block.map[0]]!=='```'+tag||lines[block.map[1]-1]!=='```')
      throw Error('已独立覆盖用例的当前版本缺唯一可核的软件用例块');
    const text=lines.slice(block.map[0]+1,block.map[1]-1).join('\n');
    let data:unknown;
    try{data=JSON.parse(text);}catch{throw Error('已独立覆盖的软件用例正文不是可核 JSON');}
    if(text!==JSON.stringify(data)&&text!==JSON.stringify(data,null,2))
      throw Error('软件用例 JSON 无法无歧义核对原字段');
    const manifest=manifestSchema.parse(data);
    for(const test of manifest.cases){
      if(reviewed.has(test.id))throw Error('多个已覆盖版本包含同一软件用例编号');
      reviewed.set(test.id,test);
    }
    return {artifact:artifact.ref,sectionDigest:createHash('sha256').update(section,'utf8').digest('hex'),cases:manifest.cases.map(test=>test.id),reviews};
  });
  if(recipe&&(reviewed.size!==recipe.length||recipe.some(test=>!reviewed.has(test.id)||botCanonicalDigest(reviewed.get(test.id))!==botCanonicalDigest(test))))
    throw Error('当前已覆盖的软件用例集合、输入或预期与冻结配方不符');
  return {bindings:softwareCaseCoverageSchema.parse(bindings),cases:nodeVerificationCasesSchema.parse([...reviewed.values()])};
}
