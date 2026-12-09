// Private ordinary Markdown regression, exact original generated handoff, no external load or execution.
import {it,expect} from 'vitest';
import {executionFixture} from './formal-b-next-execution-fixture';
import {botDocumentLinks} from '@shared/bot-document-links';
import {record,sha} from './formal-b-fixture';
it('B039 actual generated handoff and harmless plain bracketed Markdown without destination must remain readable',()=>{
 const g=executionFixture({withReview:false}),a=g.reserve('one'),doc=g.attempts.handoffForUser(g.runId,a.id),ordinary='普通说明 [已确认项] 尚待核验。';
 const evalText=(text:string)=>{try{return {ok:true,links:[...botDocumentLinks(text)]};}catch(e){return {ok:false,error:String((e as Error).message),stack:String((e as Error).stack)};}};
 const a1=evalText(doc.markdown),a2=evalText(ordinary);
 record('B039-produced-handoff-ordinary-brackets-parser-observation',{handoffId:doc.content.id,bodySha:sha(doc.markdown),body:doc.markdown,actualHandoff:a1,minimalOrdinaryText:ordinary,actualOrdinary:a2,boundary:'actual pure production markdown on actual persisted ordinary handoff; no links opened, no external execution'});
 expect(a1.ok&&a2.ok,'actual handoff and harmless ordinary bracket text must not crash production parser').toBe(true);
});
