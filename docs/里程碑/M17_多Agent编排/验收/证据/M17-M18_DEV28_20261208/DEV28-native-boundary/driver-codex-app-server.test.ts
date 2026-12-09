

describe('A089 managed exact thread setting transport (scripted protocol)',()=>{
  it.each([undefined,'fixture-original'])('requests and verifies the explicit model/effort for managed start/resume (%s)',async resumeNativeId=>{
    const {compileManagedContext}=await import('../managed-context');
    const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
    const f=setup((m,s)=>{
      if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
      if(m.method==='thread/start'||m.method==='thread/resume'){s.reply(m.id,{thread:{id:resumeNativeId??'fixture-new'},model:'fixture-exact',reasoningEffort:'high'});return true;}
      return false;
    });
    try{
      const opened=await f.inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec,model:'fixture-exact',managedEffort:'high',resumeNativeId});
      expect(f.server.calls(resumeNativeId?'thread/resume':'thread/start')[0].params).toMatchObject({model:'fixture-exact',config:{model_reasoning_effort:'high'},...(!resumeNativeId?{allowProviderModelFallback:false}:{})});
      expect(opened.nativeId).toBe(resumeNativeId??'fixture-new');expect(opened.nativeSelection).toEqual({model:'fixture-exact',effort:'high'});
      expect(f.server.calls('turn/start')).toHaveLength(0);expect(f.server.calls('thread/inject_items')).toHaveLength(0);
    }finally{await f.inst.close();}
  });
  it('refuses a mismatched or missing native setting before any managed turn starts',async()=>{
    const {compileManagedContext}=await import('../managed-context');
    const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
    for(const actual of [{model:'wrong',reasoningEffort:'high'},{model:'fixture-exact',reasoningEffort:null},{}]){
      const f=setup((m,s)=>{
        if(m.method==='config/read'){s.reply(m.id,{config:{developer_instructions:'native base'}});return true;}
        if(m.method==='thread/start'){s.reply(m.id,{thread:{id:'fixture-new'},...actual});return true;}
        return false;
      });
      try{
        await expect(f.inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec,model:'fixture-exact',managedEffort:'high'})).rejects.toThrow('未确认原受管');
        expect(f.server.calls('turn/start')).toHaveLength(0);
      }finally{await f.inst.close();}
    }
  });
});
