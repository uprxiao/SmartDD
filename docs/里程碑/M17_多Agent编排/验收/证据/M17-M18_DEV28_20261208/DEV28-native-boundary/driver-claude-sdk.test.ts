

it('A090 managed Claude uses the frozen explicit effort before any prompt and cannot fall back through the ordinary SDK mode',async()=>{
  const {compileManagedContext}=await import('../managed-context');
  const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
  const sdk=fakeSdk([ok('local synthetic reply')]),flags:unknown[]=[];
  (sdk as any).effortHook=async (setting:unknown)=>{expect(sdk.state.prompts).toHaveLength(0);flags.push(setting);};
  const inst=new ClaudeSdkInstance(async()=>sdk.fn);
  try{
    await inst.open({executable:exe,cwd:'/w',env:{},tier:'ask',managedContext:spec,model:'fixture-exact',managedEffort:'high'});
    expect(sdk.state.options).not.toHaveProperty('allowDangerouslySkipPermissions');
    expect(sdk.state.options.model).toBe('fixture-exact');
    await expect(inst.startTurn({clientInputId:'wrong',text:'must not issue',tier:'ask',model:'fixture-exact',effort:'low'})).rejects.toThrow('原受管');
    expect(sdk.state.prompts).toHaveLength(0);expect(flags).toHaveLength(0);
    await inst.startTurn({clientInputId:'exact',text:'local fixture only',tier:'ask',model:'fixture-exact',effort:'high'});
    await until(()=>sdk.state.prompts.length===1);expect(flags).toEqual([{effortLevel:'high'}]);
  }finally{await inst.close();}
});
