

test.each(['managed-good','managed-missing','ordinary-fallback'] as const)('A091 actual local ACP stdio selection does not silently fall back in managed mode (%s)',async mode=>{
  const {compileManagedContext}=await import('../managed-context');
  const {chmod,readFile}=await import('node:fs/promises');
  const root=await mkdtemp(join(tmpdir(),'wy-managed-acp-selection-')),script=join(root,'fixture-acp'),log=join(root,'requests.jsonl');
  const spec=compileManagedContext({soul:'fixture role',scope:'scope',sop:'sop',common:'rules'});
  await writeFile(script,`#!/usr/bin/env node
const fs=require('node:fs'),rl=require('node:readline').createInterface({input:process.stdin});let model='fixture-default',effort='low';
const opts=()=>[{id:'model',category:'model',type:'select',currentValue:model,options:[{value:'fixture-default'},{value:'fixture-exact'}]},{id:'thought_level',category:'thought_level',type:'select',currentValue:effort,options:[{value:'low'},{value:'medium'}]}];
rl.on('line',line=>{const m=JSON.parse(line);fs.appendFileSync(${JSON.stringify(log)},line+'\\n');if(m.id===undefined)return;
let r={};if(m.method==='initialize')r={protocolVersion:1,authMethods:[{id:'gemini-api-key'}],agentCapabilities:{_meta:{antigravity:{systemPrompt:{append:true}}}}};
else if(m.method==='session/new'||m.method==='session/resume')r={sessionId:'local-session',configOptions:opts()};
else if(m.method==='session/set_config_option'){if(m.params.configId==='model')model=m.params.value;if(m.params.configId==='thought_level')effort=m.params.value;r={configOptions:opts()};}
else if(m.method==='session/prompt')r={stopReason:'end_turn'};process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result:r})+'\\n');});
`);
  await chmod(script,0o700);const driver=antigravityAcpDriver.create();
  const options:DriverOpenOptions={executable:{path:script,version:'1.5.24'},cwd:root,env:{HOME:root,PATH:process.env.PATH??'/usr/bin:/bin',GEMINI_API_KEY:'synthetic-local-only'},tier:'ask',model:'fixture-exact',
    ...(mode!=='ordinary-fallback'?{managedContext:spec,managedEffort:mode==='managed-missing'?'high':'medium'}:{})};
  const calls=async(method:string)=>(await readFile(log,'utf8')).trim().split('\n').map(s=>JSON.parse(s)).filter(m=>m.method===method);
  try{
    if(mode==='managed-missing'){
      await expect(driver.open(options)).rejects.toThrow('未公布原受管推理档位');expect(await calls('session/prompt')).toHaveLength(0);return;
    }
    const opened=await driver.open(options);
    if(mode==='managed-good'){
      expect(opened.nativeSelection).toEqual({model:'fixture-exact',effort:'medium'});
      expect((await calls('session/set_config_option')).map(m=>[m.params.configId,m.params.value])).toEqual([['model','fixture-exact'],['thought_level','medium']]);
      await expect(driver.startTurn({clientInputId:'wrong',text:'must not send',tier:'ask',model:'fixture-exact',effort:'high'})).rejects.toThrow('原受管');
      expect(await calls('session/prompt')).toHaveLength(0);return;
    }
    const turn=finished(driver);await driver.startTurn({clientInputId:'ordinary',text:'ordinary fixture',tier:'ask',model:'fixture-exact',effort:'high'});
    expect((await turn).status).toBe('completed');expect(await calls('session/prompt')).toHaveLength(1);
  }finally{await driver.close();await rm(root,{recursive:true,force:true});}
});
