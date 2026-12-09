import {describe,expect,it} from 'vitest';
import {ClaudeClientEstimateObserver,claudeEstimateDigest,matchesClaudeEstimatePredecessor,verifyClaudeClientEstimate} from './claude-client-estimate';

const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const session=id(1);
function frame(n:number,index:number,input:number,output:number,cost:number,extra:Record<string,unknown>={}){
  return {type:'result',subtype:'success',is_error:false,session_id:session,uuid:id(n+100),user_message_uuid:id(n),
    user_message_uuids:[id(n)],result_index:index,num_turns:1,queued_turn_count:0,total_cost_usd:cost,
    modelUsage:{'fixture-model':{inputTokens:input,outputTokens:output,cacheReadInputTokens:0,cacheCreationInputTokens:0,
      costUSD:cost,costBasis:'list',canonicalModel:'fixture-canonical',provider:'fixture-provider'}},...extra};
}
const read=(o:ClaudeClientEstimateObserver,v:unknown,n:number)=>{
  const r=o.observe(v,session,id(n));expect(r.kind).toBe('observed');
  if(r.kind!=='observed')throw Error('original receipt missing');return r.receipt;
};
const use=(estimateMicros:number|null,tokens:number)=>({estimateMicros,tokens,currency:estimateMicros===null?null:'USD' as const});
describe('A065 native client result accounting',()=>{
  it('keeps original reported model fields and only differences cumulative totals of consecutive exact prompts',()=>{
    const o=new ClaudeClientEstimateObserver(true),a=read(o,frame(2,0,100,20,0.001),2),b=read(o,frame(3,1,150,45,0.0016),3);
    expect(a).toMatchObject({baseline:'fresh-query',previous:null,usage:use(1000,120)});
    expect(a.totals.models[0]).toMatchObject({model:'fixture-model',canonicalModel:'fixture-canonical',provider:'fixture-provider',costBasis:'list'});
    expect(b).toMatchObject({baseline:'previous-result',usage:use(600,75),previous:{resultIndex:0,nativeResultUuid:a.nativeResultUuid,digest:a.digest}});
    expect(o.observe(frame(2,0,100,20,0.001),session)).toEqual({kind:'duplicate'});
    expect(verifyClaudeClientEstimate(a)).toEqual(a);expect(verifyClaudeClientEstimate(b)).toEqual(b);
    expect(matchesClaudeEstimatePredecessor(b,a)).toBe(true);
    expect(verifyClaudeClientEstimate({...a,usage:use(9000,120)})).toBeNull();
    const {digest:_,...old}=b,modified={...old,usage:use(9000,75)};
    // The hash must also match the original numeric difference, not merely itself.
    const candidate={...modified,digest:claudeEstimateDigest(modified)};
    expect(verifyClaudeClientEstimate(candidate)).not.toBeNull();
    expect(matchesClaudeEstimatePredecessor(candidate,a)).toBe(false);
  });
  it('does not charge an old resumed total, the gap or a reset; an exact later anchor can start observation',()=>{
    const o=new ClaudeClientEstimateObserver(false);
    const a=read(o,frame(2,0,100,10,0.001),2);
    expect(a.usage).toBeNull();expect(a.baseline).toBe('unknown');
    expect(read(o,frame(3,1,150,30,0.002),3).usage).toEqual(use(1000,70));
    expect(read(o,frame(4,3,170,35,0.003),4).usage).toBeNull();
    expect(read(o,frame(5,4,200,45,0.004),5).usage).toEqual(use(1000,40));
    o.invalidate();
    expect(read(o,frame(6,5,10,5,0.0001),6).usage).toBeNull();
    expect(read(o,frame(7,6,20,7,0.0002),7).usage).toEqual(use(100,12));
  });
  it.each(['unknown',undefined])('does not sum amount with %s price basis but retains independent positive reported tokens',basis=>{
    const o=new ClaudeClientEstimateObserver(true),m=frame(2,0,100,20,0.001);
    const model={...m.modelUsage['fixture-model'],costBasis:basis};
    expect(read(o,{...m,modelUsage:{'fixture-model':model}},2).usage).toEqual(use(null,120));
  });
  it('leaves a rounded sub-micro/unknown estimate unknown, preserving actual reported tokens',()=>{
    const o=new ClaudeClientEstimateObserver(true);
    expect(read(o,frame(2,0,1,1,0.00000001),2).usage).toEqual(use(null,2));
  });
  it('does not attribute a different session, other prompt, missing identity, batched result or child frame to a single operation',()=>{
    const o=new ClaudeClientEstimateObserver(true),m=frame(2,0,100,20,0.001);
    expect(o.observe({...m,session_id:id(9)},session,id(2))).toEqual({kind:'unmatched'});
    expect(o.observe({...m,modelUsage:undefined},session,id(3))).toEqual({kind:'unmatched'});
    expect(o.observe(m,session,id(3))).toEqual({kind:'unmatched'});
    expect(o.observe({...m,parent_tool_use_id:'child'},session,id(2))).toEqual({kind:'unknown'});
    expect(o.observe({...m,user_message_uuid:undefined,user_message_uuids:undefined},session,id(2))).toEqual({kind:'unknown'});
    expect(o.observe({...m,user_message_uuids:[id(2),id(3)]},session,id(2))).toEqual({kind:'unknown'});
    expect(o.observe({...m,queued_turn_count:1},session,id(2))).toEqual({kind:'unknown'});
    expect(o.observe({...m,result_index:undefined},session,id(2))).toEqual({kind:'unknown'});
    expect(read(o,m,2).usage).toBeNull();
  });
  it('retains the first observation and reports same-prompt or same-result disagreement without a second amount',()=>{
    const o=new ClaudeClientEstimateObserver(true),a=read(o,frame(2,0,100,20,0.001),2);
    const other=frame(2,0,100,20,0.002),conflict=o.observe(other,session,id(3));
    expect(conflict).toMatchObject({kind:'conflict',original:a});if(conflict.kind!=='conflict')throw Error('missing conflict');
    expect(conflict.candidateRawDigest).not.toBe(a.rawDigest);
    expect(o.observe({...frame(3,1,150,30,0.0015),uuid:a.nativeResultUuid},session,id(3))).toMatchObject({kind:'conflict',original:a});
    expect(read(o,frame(4,2,200,60,0.003),4).usage).toBeNull();
    expect(o.observe(frame(2,0,100,20,0.001),session)).toEqual({kind:'duplicate'});
  });
  it('startup/resetted/negative or missing-model observations do not become a known amount',()=>{
    const o=new ClaudeClientEstimateObserver(true);
    const crash=read(o,frame(2,0,0,0,0,{is_error:true,subtype:'error_during_execution',startup_failure_reason:'fixture',num_turns:0}),2);
    expect(crash.usage).toBeNull();
    expect(read(o,frame(3,1,100,20,0.001),3).usage).toBeNull();
    expect(read(o,frame(4,2,50,10,0.0005),4).usage).toBeNull();
    const next=frame(5,3,80,20,0.001);
    expect(read(o,{...next,modelUsage:{other:next.modelUsage['fixture-model']}},5).usage).toBeNull();
  });
});
