// Intentionally synthetic ACP peer: no native credentials, Git operations or network.
const fs = require('node:fs');
const { createInterface } = require('node:readline');
const path = require('node:path');
const root=process.env.FIXTURE_ROOT;
const scenario=process.env.FIXTURE_SCENARIO || 'mixed';
const session='fixture-schedule-session';
const model='gemini-4-neon';
const send=(obj)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...obj})+'\n');
const reply=(id,result)=>send({id,result});
const update=(update)=>send({method:'session/update',params:{sessionId:session,update}});
const msg=(text)=>update({sessionUpdate:'agent_message_chunk',content:{type:'text',text}});
const modelOptions=[{id:'model',type:'select',currentValue:model,options:[{value:model}]}];
const names=['alpha','beta','gamma','delta','epsilon','zeta','eta'];
const tool=(name,status,index,out)=>update({sessionUpdate:status==='in_progress'?'tool_call':'tool_call_update',toolCallId:`call_fixture_${index}`,kind:'execute',title:`git -C ${name} pull --ff-only`,status,...(status==='in_progress'?{rawInput:{CommandLine:`git -C ${name} pull --ff-only`,WaitMsBeforeAsync:1000}}:{}),...(out===undefined?{}:{rawOutput:{exit_code:out,output:out===0?`${name}: fixture update done`:`${name}: fixture network failure; error: RPC failed; curl 18 Transferred a partial file`}})});
let releasedTimer;
let turnCount=0;
const rl=createInterface({input:process.stdin});
rl.on('line',line=>{
  const request=JSON.parse(line);
  switch(request.method){
    case 'initialize': return reply(request.id,{protocolVersion:1,authMethods:[{id:'gemini-api-key'}],agentCapabilities:{sessionCapabilities:{resume:{}}}});
    case 'authenticate': return reply(request.id,{});
    case 'session/new':
    case 'session/resume': {
      reply(request.id,{sessionId:session,configOptions:modelOptions});
      update({sessionUpdate:'available_commands_update',availableCommands:[]}); return;
    }
    case 'session/set_config_option': return reply(request.id,{configOptions:modelOptions});
    case 'session/prompt': {
      turnCount++;
      fs.writeFileSync(path.join(root,'turn-count'),String(turnCount));
      if(turnCount!==1){msg('SECOND: purely synthetic next task');return reply(request.id,{stopReason:'end_turn'});}
      if(scenario==='foreground-no-final')msg('PROGRESS ONLY: scheduling operations.');
      for(const [index,name] of names.entries()) tool(name,'in_progress',index);
      if(scenario==='daemon')update({sessionUpdate:'tool_call',toolCallId:'call_daemon',kind:'execute',title:'Permanent fixture monitor',status:'in_progress',rawInput:{CommandLine:'fixture daemon',IsDaemon:true}});
      msg('PROGRESS ONLY: waiting for all seven operations.');
      if(scenario!=='foreground-no-final')reply(request.id,{stopReason:'end_turn'});
      // The barrier proves a second notification after the prompt response was sent.
      setTimeout(()=>{update({sessionUpdate:'available_commands_update',availableCommands:[{name:'fixture-after-end'}]});fs.writeFileSync(path.join(root,'prompt-ended'),'yes');},20);
      releasedTimer=setInterval(()=>{
        if(!fs.existsSync(path.join(root,'release')))return;
        clearInterval(releasedTimer);
        if(scenario==='lost'){process.exit(0);return;}
        if(scenario==='native-only'){fs.writeFileSync(path.join(root,'results-sent'),'yes');return;}
        const limit=scenario==='all-success'?names.length:names.length;
        for(let index=0;index<limit;index++){
          const out=(scenario==='mixed'||scenario==='mixed-final'||scenario==='retry') && index>=3?1:0;
          // Real ACP uses status=completed for a command whose exit code is nonzero.
          tool(names[index],'completed',index,out);
        }
        if(scenario==='all-success'||scenario==='daemon')msg('FINAL REPORT: seven confirmed updates.');
        if(scenario==='foreground-no-final')reply(request.id,{stopReason:'end_turn'});
        if(scenario==='mixed-final')msg('FINAL REPORT: three confirmed updates and four failed operations.');
        update({sessionUpdate:'available_commands_update',availableCommands:[{name:'fixture-after-results'}]});
        fs.writeFileSync(path.join(root,'results-sent'),'yes');
      },5);
      return;
    }
    case 'session/cancel': if(releasedTimer)clearInterval(releasedTimer);return;
    default: return reply(request.id,{});
  }
});
rl.on('close',()=>{if(releasedTimer)clearInterval(releasedTimer);process.exit(0);});
