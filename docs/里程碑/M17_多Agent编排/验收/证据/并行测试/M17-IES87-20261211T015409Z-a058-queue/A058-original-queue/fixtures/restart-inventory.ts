import {createServer, type IncomingMessage, type ServerResponse} from 'node:http';
import {randomUUID} from 'node:crypto';

type Block = {type:string; text?:string; id?:string; name?:string; tool_use_id?:string; content?:string|Block[]};
type Request = {model:string; system:unknown; stream?:boolean; tools?:{name:string}[]; messages:{role:string;content:string|Block[]}[]};
const countName='mcp__wy_native_probe__wy_work_';
const toolNames=new Set(['wy_ping',...['context','input','submit_fixture'].map(name=>countName+name)]);
export const loopbackFixtureKey='willyou-public-synthetic-loopback-only';

function text(content:unknown):string {
  if(typeof content==='string')return content;
  if(Array.isArray(content))return content.map(block=>block.text??text(block.content)).join('\n');
  return '';
}
function data(block:Block|undefined) {
  if(!block)throw Error('tool result absent');
  return JSON.parse(text(block.content));
}
function reply(res:ServerResponse,model:string,answer:{text:string}|{name:string;input:unknown},tokens:number,stream:boolean) {
  const tool='name' in answer;
  const block=tool?{type:'tool_use',id:'toolu_'+randomUUID(),name:answer.name,input:{}}:{type:'text',text:''};
  const message={id:'msg_'+randomUUID(),type:'message',role:'assistant',model,content:[],stop_reason:null,stop_sequence:null,usage:{input_tokens:tokens,output_tokens:0}};
  const stopped=tool?'tool_use':'end_turn';
  if(!stream) {
    const content=tool?{...block,input:answer.input}:{...block,text:answer.text};
    res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({...message,content:[content],stop_reason:stopped,usage:{...message.usage,output_tokens:32}}));
    return;
  }
  res.writeHead(200,{'content-type':'text/event-stream'});
  const frame=(type:string,payload:Record<string,unknown>)=>res.write('event: '+type+'\ndata: '+JSON.stringify({type,...payload})+'\n\n');
  frame('message_start',{message});
  frame('content_block_start',{index:0,content_block:block});
  frame('content_block_delta',{index:0,delta:tool?{type:'input_json_delta',partial_json:JSON.stringify(answer.input)}:{type:'text_delta',text:answer.text}});
  frame('content_block_stop',{index:0});
  frame('message_delta',{delta:{stop_reason:stopped,stop_sequence:null},usage:{output_tokens:32}});
  frame('message_stop',{});
  res.end();
}
type ResponsePlan={kind:string;answer:{text:string}|{name:string;input:unknown};usage?:number};
export async function localInventory(model:string, note:(entry:unknown)=>void, options:{
  port?:number;
  owned?:(request:IncomingMessage)=>boolean;
  document?:(request:Request, context:{response:ServerResponse})=>ResponsePlan|null|Promise<ResponsePlan|null>;
}={}) {
  let attempts=0,warmups=0,compactions=0;
  const server=createServer((req,res)=>{void(async()=>{
    const url=new URL(req.url??'','http://127.0.0.1');
    const fail=(status:number,label:string)=>{
      note({error:label,status});
      res.writeHead(status,{'content-type':'application/json'}).end(JSON.stringify({type:'error',error:{type:'invalid_request_error',message:label}}));
    };
    const authorized=options.owned
      ? req.headers.authorization==='Bearer magpie-claude'&&options.owned(req)
      : req.headers['x-api-key']===loopbackFixtureKey||req.headers.authorization==='Bearer '+loopbackFixtureKey;
    if(req.socket.remoteAddress!=='127.0.0.1'||++attempts>100||!authorized)return fail(403,'outside local fixture');
    if(req.method==='GET'&&url.pathname==='/v1/models') {
      return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({data:[{id:model,display_name:'Local inventory simulation',max_input_tokens:400000,capabilities:{effort:{supported:true,high:{supported:true},default_level:'high'}}}]}));
    }
    if(req.method!=='POST'||!['/v1/messages','/v1/messages/count_tokens'].includes(url.pathname))return fail(403,'unexpected local route');
    const chunks:Buffer[]=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>9*1024*1024)return fail(413,'fixture request too large');chunks.push(chunk);}
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8')) as Request;
    const names=body.tools?.map(tool=>tool.name)??[];
    const role=JSON.stringify(body.system??'').match(/WY-NATIVE-[a-f0-9-]{36}/i)?.[0];
    if(body.model!==model)return fail(403,'unexpected fixture model');
    const business=names.some(name=>/__(wy_work_submit_plan|wy_work_prepare_attempt|wy_group_context|wy_work_context)$/.test(name))&&names.some(name=>!name.startsWith(countName));
    if(!business&&names.some(name=>!toolNames.has(name)))return fail(403,'unexpected fixture tool');
    if(url.pathname.endsWith('/count_tokens')) {
      note({kind:'count',size});
      return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({input_tokens:Math.min(180000,Math.ceil(size/4))}));
    }
    if(names.includes('wy_ping')) {
      note({kind:'ping'});
      return reply(res,model,{name:'wy_ping',input:{}},500,!!body.stream);
    }
    if(business) {
      if(!options.document)return fail(403,'business phase is unarmed');
      try{
        const outcome=await options.document(body,{response:res});
        if(!outcome||res.destroyed)return;
        note({kind:outcome.kind,size,names:names.length});
        return reply(res,model,outcome.answer,outcome.usage??1800,!!body.stream);
      }catch(error){
        note({kind:'business-fixture-error',detail:error instanceof Error?error.message.slice(0,300):'unknown',size,toolNames:names});
        return fail(400,'bounded business fixture could not classify request');
      }
    }
    if(!role)return fail(403,'original synthetic role absent');
    const messages=body.messages;
    const last=messages.at(-1);
    const lastText=text(last?.content);
    const baseType=typeof last?.content==='string'?['text']:last?.content.map(block=>block.type)??[];
    const latestAssistant=messages.findLastIndex(message=>message.role==='assistant');
    const currentPlainEntries=messages.slice(latestAssistant+1).filter(message=>message.role==='user')
      .flatMap(message=>typeof message.content==='string'?[message.content]:message.content.filter(block=>block.type==='text').map(block=>block.text??''));
    const currentKind=currentPlainEntries.findLast(entry=>/^(WARMUP|REVIEW)\./.test(entry))?.split('.',1)[0];
    const isCompaction=currentPlainEntries.some(entry=>/provide a detailed summary|summari[sz]e this conversation|summary of the conversation|your task is to create a detailed summary/i.test(entry.slice(0,1800)));
    let answer:{text:string}|{name:string;input:unknown},kind:string,usage=1800;
    if(isCompaction) {
      compactions++;
      kind='compact';
      answer={text:'<summary>Bounded synthetic inventory audit. Continue the current REVIEW step and read the fresh contract and original digit before any submission.</summary>'};
    } else if(currentKind==='WARMUP') {
      warmups++;
      kind='warmup';
      usage=warmups>=2?378000:26000;
      answer={text:'READY'};
    } else if(baseType.includes('tool_result')) {
      const lookup=new Map<string,Block>();
      for(const message of messages)if(Array.isArray(message.content))for(const block of message.content)if(block.type==='tool_use'&&block.id)lookup.set(block.id,block);
      const result=(last?.content as Block[]).find(block=>block.type==='tool_result');
      const from=result?.tool_use_id&&lookup.get(result.tool_use_id)?.name;
      if(from===countName+'context'){
        const current=data(result);
        const ref=current.inputs?.find((item:{ref:string})=>/^count-v\d+$/.test(item.ref))?.ref;
        if(!ref)return fail(409,'current tool lacked a source reference');
        kind='input';
        answer={name:countName+'input',input:{ref}};
      } else if(from===countName+'input'){
        const documentResult=messages.slice(0,-1).reverse().flatMap(message=>Array.isArray(message.content)?message.content:[]).find(block=>block.type==='tool_result'&&block.tool_use_id&&lookup.get(block.tool_use_id)?.name===countName+'context');
        const document=data(documentResult);
        const input=data(result);
        const expected=Number(/Expected count: (\d+)/.exec(document.markdown)?.[1]);
        const observed=Number(Buffer.from(input.base64,'base64').toString('utf8'));
        if(!Number.isInteger(expected)||!Number.isInteger(observed)||!/^inventory-v\d+$/.test(document.ref))return fail(409,'current tool failed exact source shape');
        kind='submit';
        answer={name:countName+'submit_fixture',input:{contract_ref:document.ref,role_code:role,delta:observed-expected,verdict:observed===expected?'match':'mismatch'}};
      } else if(from===countName+'submit_fixture'){
        const receipt=data(result);
        if(receipt.accepted!==true)return fail(409,'missing observed submission receipt');
        kind='done';
        answer={text:'Synthetic inventory receipt accepted.'};
      } else {
        return fail(409,'unexpected tool result');
      }
    } else if(currentKind==='REVIEW'||compactions>0){
      kind='current';
      answer={name:countName+'context',input:{}};
    } else {
      note({kind:'unrecognized-shape',size,baseType,hasReview:messages.some(message=>text(message.content).startsWith('REVIEW.')),hasWarmup:messages.some(message=>text(message.content).startsWith('WARMUP.')),currentKind,entries:currentPlainEntries.map(entry=>({length:entry.length,summary:/summary/i.test(entry.slice(0,1000)),systemReminder:entry.startsWith('<system-reminder>')})),compactions});
      return fail(409,'unknown synthetic inventory entry');
    }
    note({kind,size,baseType,compactions,usage});
    return reply(res,model,answer,usage,!!body.stream);
  })().catch(error=>{
    note({kind:'fixture-error',name:error instanceof Error?error.name:'unknown'});
    if(!res.headersSent)res.writeHead(500).end();else res.destroy();
  });});
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen({host:'127.0.0.1',port:options.port??0,exclusive:true},resolve);});
  const address=server.address();
  if(!address||typeof address==='string')throw Error('missing isolated physical listener');
  return {endpoint:'http://127.0.0.1:'+address.port,port:address.port,async close(){server.closeAllConnections();await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}};
}
