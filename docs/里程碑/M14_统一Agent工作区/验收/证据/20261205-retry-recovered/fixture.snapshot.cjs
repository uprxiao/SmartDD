const fs=require('node:fs'),path=require('node:path'),readline=require('node:readline'),{randomUUID}=require('node:crypto');
const root=path.dirname(__filename);
const args=process.argv.slice(2);
if(args[0]==='--version'){console.log('codex-cli 0.173.0');process.exit(0);}
if(args[0]==='login'&&args[1]==='status'){console.log('Logged in using ChatGPT');process.exit(0);}
if(args[0]!=='app-server')process.exit(1);
let threadId=randomUUID(),turnId=null;
const send=o=>process.stdout.write(JSON.stringify(o)+'\n'),reply=(id,result={})=>send({id,result}),notify=(method,params)=>send({method,params});
const rl=readline.createInterface({input:process.stdin});
function gate(name,fn){const timer=setInterval(()=>{if(fs.existsSync(path.join(root,name))){clearInterval(timer);fn();}},80);timer.unref();}
function error(n,willRetry=true){notify('error',{threadId,turnId,willRetry,error:{message:willRetry?'Reconnecting... '+n+'/5':'synthetic retry exhausted',codexErrorInfo:{responseStreamDisconnected:{httpStatusCode:503}}}});}
rl.on('line',line=>{let m;try{m=JSON.parse(line)}catch{return};const {id,method,params={}}=m;if(id===undefined)return;
 switch(method){
  case 'initialize':return reply(id,{userAgent:'isolated retry fixture'});
  case 'account/read':return reply(id,{account:{type:'chatgpt',email:'synthetic@example.invalid',planType:'pro'}});
  case 'model/list':return reply(id,{data:[{id:'gpt-5.4',model:'gpt-5.4',displayName:'Gpt fixture',isDefault:true,supportedReasoningEfforts:[{reasoningEffort:'medium'},{reasoningEffort:'high'}],defaultReasoningEffort:'medium'}],nextCursor:null});
  case 'config/read':return reply(id,{config:{model:'gpt-5.4',developer_instructions:null}});
  case 'skills/list':return reply(id,{data:[{skills:[]}]});
  case 'mcpServerStatus/list':return reply(id,{data:params.serverName?[{name:params.serverName,runtimeStatus:'running',tools:{synthetic_fixture:{}}}]:[]});
  case 'thread/start':return reply(id,{thread:{id:threadId},model:'gpt-5.4',reasoningEffort:'medium'});
  case 'thread/resume':threadId=params.threadId;return reply(id,{thread:{id:threadId},model:'gpt-5.4',reasoningEffort:'medium'});
  case 'turn/start':{
   turnId=randomUUID();notify('turn/started',{threadId,turn:{id:turnId}});reply(id,{turn:{id:turnId}});
   setTimeout(()=>{error(2);gate('recover',()=>{
    const itemId='reply-'+turnId;notify('item/started',{threadId,turnId,item:{id:itemId,type:'agentMessage',text:''}});
    notify('item/agentMessage/delta',{threadId,turnId,itemId,delta:'B16_RECOVERED_REPLY'});
    gate('finish',()=>{notify('item/completed',{threadId,turnId,item:{id:itemId,type:'agentMessage',text:'B16_RECOVERED_REPLY'}});notify('turn/completed',{threadId,turn:{id:turnId,status:'completed'}})});
   });},300);return;
  }
  case 'turn/interrupt':reply(id,{});notify('turn/completed',{threadId,turn:{id:turnId,status:'interrupted'}});return;
  case 'thread/goal/get':return reply(id,{goal:null});
  default:return reply(id,{});
 }
});
