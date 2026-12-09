
test('A091 actual real AGY managed exact local synthetic provider, native start/reopen, no fallback',async()=>{
  const {compileManagedContext}=await import('../managed-context');
  const {createHash}=await import('node:crypto');
  const {realpathSync}=await import('node:fs');
  const home=realpathSync(await mkdtemp(join(tmpdir(),'wy28-real-managed-agy-'))),cwd=join(home,'project');
  await mkdir(cwd);
  const model='gemini-4-neon',effort='medium',key='WY-LOCAL-SYNTHETIC-DEV28-AGY',marker='WY_DEV28_STATIC_ROLE_71';
  const spec=compileManagedContext({soul:'Local fixture only '+marker,scope:'Only test loopback response',sop:'Do not access other data',common:'No actual provider credential or real business'});
  const traffic:{model:string;keyMatches:boolean;hasRole:boolean;marker:string;thinking:unknown;markers:{role:string;values:string[]}[]}[]=[],steps:Record<string,unknown>[]=[];
  const server=createServer(async(req,res)=>{
    let raw='';for await(const chunk of req)raw+=chunk;
    const body=JSON.parse(raw),m=/\/v1beta\/models\/([^:]+):streamGenerateContent/.exec(new URL(req.url!,'http://localhost').pathname)?.[1]??'';
    const role=JSON.stringify(body.systemInstruction??body.system_instruction??{});
    // The native title request differs from the selected main model, and
    // resumed actual user material may precede other native prompt parts.
    // Preserve all observed per-entry markers and classify the last actual
    // user marker rather than first regex in the last arbitrary item.
    const markers=(body.contents??[]).map((x:any)=>({role:String(x.role??''),values:[...JSON.stringify(x).matchAll(/WY-DEV28-(?:FIRST|RESUME|WRONG)/g)].map(y=>y[0])}));
    const message=markers.filter((x:any)=>x.role==='user').flatMap((x:any)=>x.values).at(-1)??'side-request';
    traffic.push({model:m,keyMatches:req.headers['x-goog-api-key']===key,hasRole:role.includes(marker),marker:message,thinking:body.generationConfig?.thinkingConfig??body.generation_config?.thinking_config??null,markers});
    res.writeHead(200,{'content-type':'text/event-stream'}).end('data: '+JSON.stringify({candidates:[{index:0,content:{role:'model',parts:[{text:'Local synthetic managed answer'}]},finishReason:'STOP'}],modelVersion:m})+'\n\n');
  });
  let driver:DriverInstance|undefined;
  try{
    server.listen(0,'127.0.0.1');await once(server,'listening');const address=server.address();if(!address||typeof address==='string')throw Error('missing local server');
    const options:DriverOpenOptions={executable:{path:executable!,version:'1.5.24'},cwd,env:{HOME:home,TMPDIR:home,PATH:'/usr/bin:/bin',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1',GEMINI_API_KEY:key,GOOGLE_GEMINI_BASE_URL:`http://127.0.0.1:${address.port}`},tier:'ask',model,managedContext:spec,managedEffort:effort,extraArgs:antigravityArgs(join(home,'.gemini'))};
    driver=antigravityAcpDriver.create();
    const first=await driver.open(options);steps.push({phase:'open',nativeId:first.nativeId,nativeSelection:first.nativeSelection,transport:first.managedContextTransport});expect(first.nativeSelection).toEqual({model,effort});
    const old=traffic.length;
    await expect(driver.startTurn({clientInputId:'wrong',text:'WY-DEV28-WRONG',model,effort:'high',tier:'ask'})).rejects.toThrow('原受管');
    expect(traffic).toHaveLength(old);
    const one=finished(driver);await driver.startTurn({clientInputId:'exact-first',text:'WY-DEV28-FIRST',model,effort,tier:'ask'});expect(await one).toMatchObject({status:'completed',answer:'Local synthetic managed answer'});
    await driver.close();driver=antigravityAcpDriver.create();
    const second=await driver.open({...options,resumeNativeId:first.nativeId});steps.push({phase:'resume',nativeId:second.nativeId,nativeSelection:second.nativeSelection,transport:second.managedContextTransport});
    expect(second.nativeId).toBe(first.nativeId);expect(second.nativeSelection).toEqual({model,effort});
    const two=finished(driver);await driver.startTurn({clientInputId:'exact-resume',text:'WY-DEV28-RESUME',model,effort,tier:'ask'});expect(await two).toMatchObject({status:'completed',answer:'Local synthetic managed answer'});
    const business=traffic.filter(t=>t.model===model);
    expect(business.map(t=>t.marker)).toEqual(['WY-DEV28-FIRST','WY-DEV28-RESUME']);expect(business.every(t=>t.keyMatches&&t.hasRole&&JSON.stringify(t.thinking).includes('MEDIUM'))).toBe(true);
    expect(traffic.every(t=>t.keyMatches&&t.marker!=='WY-DEV28-WRONG')).toBe(true);
    // Record, do not hide or credit, native side-model requests; a future
    // real supplier must independently qualify their usage/permissions.
    expect(traffic.filter(t=>t.model!==model).every(t=>!t.hasRole)).toBe(true);
  }finally{
    await driver?.close();if(server.listening)await new Promise<void>(r=>{server.close(()=>r());server.closeAllConnections();});
    await writeFile(process.env.WY_DEV28_AGY_OBSERVATION!,JSON.stringify({actualBinary:executable,roleDigest:spec.payloadDigest,localFixture:true,steps,traffic,scope:'Actual installed AGY native with only synthetic loopback response; no actual provider/professional operation, no natural compression/OS ACL proof'},null,2)+'\n');
    await rm(home,{recursive:true,force:true});
  }
},60000);
