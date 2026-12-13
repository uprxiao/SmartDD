import { createHash } from 'node:crypto';
import { z } from 'zod';
import { botRequirementAttachmentSchema } from '@shared/bot-work';
import { softwareVerificationRecipeSchema } from './software-verification-runtime';

const file = z.object({
  path:z.string(),
  confirmedAttachment:z.object({name:z.string(),digest:z.string(),bytes:z.number()}).strict(),
}).strict();
const bundle = z.object({entry:z.string(),files:z.array(file)}).strict();

/** Convert expected attachment identity to exact persisted refs from the confirmed Work. */
export function bindFrozenQaRecipe(
  raw:unknown,
  attachments:readonly z.infer<typeof botRequirementAttachmentSchema>[],
  read:(id:string)=>Buffer,
){
  const template=z.object({launcher:bundle,oracle:bundle}).passthrough().parse(raw);
  const bind=(source:z.infer<typeof bundle>)=>({
    entry:source.entry,
    files:source.files.map(({path,confirmedAttachment})=>{
      const candidates=attachments.filter(attachment=>attachment.name===confirmedAttachment.name);
      if(candidates.length!==1)throw Error('QA attachment missing or ambiguous');
      const [attachment]=candidates;
      const content=attachment.content,bytes=read(content.id);
      if(content.digest!==confirmedAttachment.digest||content.bytes!==confirmedAttachment.bytes
        ||bytes.length!==content.bytes||createHash('sha256').update(bytes).digest('hex')!==content.digest)
        throw Error('QA attachment bytes or revision changed');
      return {path,content};
    }),
  });
  return softwareVerificationRecipeSchema.parse({...template,launcher:bind(template.launcher),oracle:bind(template.oracle)});
}
