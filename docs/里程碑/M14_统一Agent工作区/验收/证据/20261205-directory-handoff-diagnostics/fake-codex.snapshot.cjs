const fs=require('node:fs'),path=require('node:path'),readline=require('node:readline'),{randomUUID}=require('node:crypto');
const root=path.dirname(__filename);
const args=process.argv.slice(2);
if(args[0]==='--version'){console.log('codex-cli 0.173.0');process.exit(0);}
if(args[0]==='login'&&args[1]==='status'){console.log('Logged in using ChatGPT');process.exit(0);}
if(args[0]!=='app-server')process.exit(1);
let threadId=randomUUID(),turnId=null;
const send=o=>process.stdout.write(JSON.stringify(o)+'\n'),reply=(id,result={})=>send({id,result}),notify=(method,params)=>send({method,params});
const log=(method,fields={})=>fs.appendFileSync(path.join(root,'native-events.jsonl'),JSON.stringify({method,pid:process.pid,threadId,...fields})+'\n');
log('process.start');
const rl=readline.createInterface({input:process.stdin});
rl.on('line',line=>{let m;try{m=JSON.parse(line)}catch{return};const {id,method,params={}}=m;if(id===undefined)return;
 switch(method){
  case 'initialize':return reply(id,{userAgent:'isolated queue fixture'});
  case 'account/read':return reply(id,{account:{type:'chatgpt',email:'synthetic@example.invalid',planType:'pro'}});
  case 'model/list':return reply(id,{data:[{id:'gpt-5.4',model:'gpt-5.4',displayName:'Gpt fixture',isDefault:true,supportedReasoningEfforts:[{reasoningEffort:'medium'},{reasoningEffort:'high'}],defaultReasoningEffort:'medium'}],nextCursor:null});
  case 'config/read':return reply(id,{config:{model:'gpt-5.4',developer_instructions:null}});
  case 'skills/list':return reply(id,{data:[{skills:[]}]});
  case 'mcpServerStatus/list':return reply(id,{data:params.serverName?[{name:params.serverName,runtimeStatus:'running',tools:{synthetic_fixture:{}}}]:[]});
  case 'thread/start':log(method);return reply(id,{thread:{id:threadId},model:'gpt-5.4',reasoningEffort:'medium'});
  case 'thread/resume':threadId=params.threadId;log(method);return reply(id,{thread:{id:threadId},model:'gpt-5.4',reasoningEffort:'medium'});
  case 'turn/start':{
   turnId=randomUUID();const nativeTurnId=turnId,input=params.input?.find(v=>v.type==='text')?.text??'',clientInputId=params.clientUserMessageId;
   log(method,{turnId,clientInputId,input});notify('turn/started',{threadId,turn:{id:turnId}});reply(id,{turn:{id:turnId}});
   const initial=input==='B18_OLD_USER_INPUT',text=initial?'B18_OLD_HISTORY':'B18_RECOVERED_REPLY '+clientInputId;
   setTimeout(()=>{
    const itemId='reply-'+nativeTurnId;
    notify('item/started',{threadId,turnId:nativeTurnId,item:{id:itemId,type:'agentMessage',text:''}});
    notify('item/agentMessage/delta',{threadId,turnId:nativeTurnId,itemId,delta:text});
    if(initial)notify('thread/tokenUsage/updated',{threadId,turnId:nativeTurnId,tokenUsage:{last:{totalTokens:20000},modelContextWindow:475000}});
    notify('item/completed',{threadId,turnId:nativeTurnId,item:{id:itemId,type:'agentMessage',text}});
    notify('turn/completed',{threadId,turn:{id:nativeTurnId,status:'completed'}});
   },initial?200:900);return;

  }
  case 'turn/interrupt':reply(id,{});notify('turn/completed',{threadId,turn:{id:turnId,status:'interrupted'}});return;
  case 'thread/goal/get':return reply(id,{goal:null});
  default:return reply(id,{});
 }
});
