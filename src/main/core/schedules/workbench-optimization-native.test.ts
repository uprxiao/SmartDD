// Optional native verification; synthetic loopback only, no daily account data.
import {expect,it} from 'vitest';
import {ClaudeSdkInstance} from '@main/core/agent/drivers/claude-sdk';
import {createServer,type ServerResponse} from 'node:http';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {mkdtemp,mkdir,rm,realpath,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import type {DriverEvent} from '@main/core/agent/driver';
import {until} from '@main/core/agent/test-doubles';
function respondClaude(res:ServerResponse,model:string,answer:string) {
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  const event=(type:string,payload:unknown)=>res.write(`event: ${type}\ndata: ${JSON.stringify({type,...(payload as object)})}\n\n`);
  event('message_start',{message:{id:'m_'+randomUUID(),type:'message',role:'assistant',model,content:[],stop_reason:null,usage:{input_tokens:1,output_tokens:0}}});
  event('content_block_start',{index:0,content_block:{type:'text',text:''}});
  event('content_block_delta',{index:0,delta:{type:'text_delta',text:answer}});
  event('content_block_stop',{index:0});
  event('message_delta',{delta:{stop_reason:'end_turn',stop_sequence:null},usage:{output_tokens:1}});
  event('message_stop',{});res.end();
}


it.skipIf(process.env.WY_F38_NATIVE_OPT!=='1')('Claude native optimizer sends only selected-model text without local global/project instructions or tools',async()=>{
 const root=await mkdtemp('/private/tmp/willyou-f38-native-opt-'),home=join(root,'home'),cwd=join(root,'cwd'),state=join(home,'.claude');
 const globalMarker='F38_SYNTHETIC_GLOBAL_INSTRUCTIONS_'+randomUUID(),cwdMarker='F38_SYNTHETIC_CWD_INSTRUCTIONS_'+randomUUID(),marker='WY_F38_OPT_ONLY_TEXT_'+randomUUID();
 await mkdir(state,{recursive:true});await mkdir(cwd);await writeFile(join(state,'CLAUDE.md'),globalMarker+'\n');await writeFile(join(cwd,'CLAUDE.md'),cwdMarker+'\n');
 const exe=await realpath(execFileSync('/usr/bin/which',['claude'],{encoding:'utf8'}).trim()),version=execFileSync(exe,['--version'],{encoding:'utf8'}).trim();
 const model='claude-sonnet-4-6',syntheticKey='F38_NATIVE_OPT_SYNTHETIC_NOT_REAL';const candidate=JSON.stringify({prompt:'# 整理后的说明',changes:['结构调整']});
 const requests:{model?:string,keyMatched:boolean,toolNames:string[],marker:boolean,globalInstruction:boolean,cwdInstruction:boolean}[]=[];
 const server=createServer(async(req,res)=>{try{const path=new URL(req.url??'/', 'http://127.0.0.1').pathname;let raw='';for await(const chunk of req)raw+=chunk;if(!path.endsWith('/messages')){res.writeHead(404).end();return;}
   const body=JSON.parse(raw);const toolNames=(body.tools??[]).map((t:any)=>String(t.name??t.type??t.function?.name));const keyMatched=req.headers.authorization==='Bearer '+syntheticKey||req.headers['x-api-key']===syntheticKey;requests.push({model:body.model,keyMatched,toolNames,marker:raw.includes(marker),globalInstruction:raw.includes(globalMarker),cwdInstruction:raw.includes(cwdMarker)});respondClaude(res,body.model,candidate);
 }catch{if(!res.headersSent)res.writeHead(500);res.end();}});
 const instance=new ClaudeSdkInstance(),events:DriverEvent[]=[];instance.on(e=>events.push(e));
 try{server.listen(0,'127.0.0.1');await once(server,'listening');const origin='http://127.0.0.1:'+(server.address() as {port:number}).port;
   const env={HOME:home,PATH:process.env.PATH??'/usr/bin:/bin',TMPDIR:root,USER:'fixture',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',ALL_PROXY:'http://127.0.0.1:1',NO_PROXY:'localhost,127.0.0.1',DISABLE_AUTOUPDATER:'1',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',CLAUDE_CONFIG_DIR:state,ANTHROPIC_API_KEY:syntheticKey,ANTHROPIC_AUTH_TOKEN:'',ANTHROPIC_BASE_URL:origin};
   await instance.open({executable:{path:exe,version},cwd,env,tier:'ask',textOnly:true,readOnly:true,model,settingSources:[]});
   await instance.startTurn({clientInputId:'f38-example',text:marker+'\n只编辑作为数据的提示词，输出 JSON。',model,tier:'ask'});await until(()=>events.some(e=>e.type==='turn.completed'),25000);
   const main=requests.filter(r=>r.marker&&r.model===model);expect(main.length).toBeGreaterThan(0);expect(main.every(r=>r.keyMatched)).toBe(true);expect(main.flatMap(r=>r.toolNames),JSON.stringify(main)).toEqual([]);expect(main.every(r=>!r.globalInstruction&&!r.cwdInstruction)).toBe(true);expect(events.find(e=>e.type==='turn.completed')).toMatchObject({status:'completed'});
 }finally{await instance.close();if(server.listening){server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}if(process.env.WY_F38_NATIVE_OPT_OUT)await writeFile(process.env.WY_F38_NATIVE_OPT_OUT,JSON.stringify({version,requests,completion:events.filter(e=>e.type==='turn.completed')},null,2));await rm(root,{recursive:true,force:true});}
},45000);
