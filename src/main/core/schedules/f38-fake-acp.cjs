const fs=require('node:fs'),path=require('node:path');
const readline=require('node:readline');
const session='f38-synthetic-session';
const root=process.env.F38_ROOT;
const options=[{id:'model',type:'select',currentValue:'gemini-fixture',options:[{value:'gemini-fixture'}]}];
const send=(m)=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...m})+'\n');
const reply=(r,result)=>send({id:r.id,result});
const update=(update)=>send({method:'session/update',params:{sessionId:session,update}});
const rl=readline.createInterface({input:process.stdin});
rl.on('line',line=>{
 const r=JSON.parse(line);
 if(r.method==='initialize')return reply(r,{protocolVersion:1,authMethods:[{id:'gemini-api-key'}],agentCapabilities:{sessionCapabilities:{resume:{}}}});
 if(r.method==='authenticate')return reply(r,{});
 if(r.method==='session/new'||r.method==='session/resume'){
    reply(r,{sessionId:session,configOptions:options});
    update({sessionUpdate:'available_commands_update',availableCommands:[]});return;
 }
 if(r.method==='session/set_config_option')return reply(r,{configOptions:options});
 if(r.method==='session/prompt'){
    fs.appendFileSync(path.join(root,'native-prompts.ndjson'),JSON.stringify(r.params.prompt)+'\n');
    update({sessionUpdate:'agent_message_chunk',content:{type:'text',text:'FIXTURE FINAL: synthetic no-side-effect ACP output.\nWILLYOU_SCHEDULE_RESULT: COMPLETED'}});
    return reply(r,{stopReason:'end_turn'});
 }
 if(r.id!==undefined)reply(r,{});
});
rl.on('close',()=>process.exit(0));
