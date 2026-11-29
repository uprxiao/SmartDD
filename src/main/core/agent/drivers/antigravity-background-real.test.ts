import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {expect,it} from 'vitest';
import {antigravityAcpDriver, antigravityArgs} from '@main/core/agent/drivers/antigravity-acp';
import type {DriverEvent} from '@main/core/agent/driver';
import {until} from '@main/core/agent/test-doubles';

const executable=process.env.SMARTDD_F35_AGY_BIN;
const model='gemini-4-carbon';
it.skipIf(!executable)('real agy background native completion occurs after parent progress and is never lost',async()=>{
  const root=await mkdtemp(join(tmpdir(),'willyou-real-agy-background-fixture-'));
  const cwd=join(root,'work');await mkdir(cwd);
  const events:Array<{at:number;event:DriverEvent}>=[];
  const requests:Array<{id:number;toolResponse:boolean;commandTool:boolean;url?:string;latest:string}>=[];
  const command="/bin/sleep 3; /usr/bin/printf 'WY-SYNTHETIC-COMMAND-END'; exit 7";
  let sends=0, commandStep=0;
  const server=createServer(async(req,res)=>{
    if(req.headers['x-goog-api-key']!=='WY-AGY-BACKGROUND-SYNTHETIC'){res.writeHead(403).end();return;}
    let raw='';for await(const c of req)raw+=c;
    const payload=JSON.parse(raw);const latest=JSON.stringify(payload.contents.at(-1));
    const toolResponse=latest.includes('functionResponse');
    const commandTool=!!payload.tools?.some((tool:any)=>tool.functionDeclarations?.some((decl:any)=>decl.name==='run_command'));
    requests.push({id:++sends,toolResponse,commandTool,url:req.url?.split('?')[0],latest:latest.slice(0,3000)});
    const part=!commandTool?{text:'auxiliary synthetic response'}:commandStep++===0?{functionCall:{name:'run_command',args:{CommandLine:command,WaitMsBeforeAsync:1000,toolSummary:'Isolated synthetic finite operation'}},thoughtSignature:'d2lsbHlvdS1iYWNrZ3JvdW5kLXRlc3Q='}:commandStep===2?{text:'PROGRESS ONLY: awaiting the synthetic operation.'}:{text:'FINAL REPORT: synthetic operation outcome accounted for.'};
    res.writeHead(200,{'Content-Type':'text/event-stream'}).end('data: '+JSON.stringify({candidates:[{index:0,content:{role:'model',parts:[part]},finishReason:'STOP'}],modelVersion:model})+'\n\n');
  });
  const driver=antigravityAcpDriver.create();
  driver.on(e=>{events.push({at:Date.now(),event:e});if(e.type==='request'&&e.kind==='tool_approval'){const allow=JSON.stringify(e.payload).includes(command);void driver.respond(e.requestKey,{behavior:allow?'allow':'deny'}).catch(()=>{});}});
  try{
    server.listen(0,'127.0.0.1');await once(server,'listening');const address=server.address();if(!address||typeof address==='string')throw Error('fixture not listening');
    const home={HOME:root,TMPDIR:root,XDG_CACHE_HOME:root,XDG_CONFIG_HOME:root,XDG_DATA_HOME:root,PATH:'/usr/bin:/bin',HTTP_PROXY:'http://127.0.0.1:1',HTTPS_PROXY:'http://127.0.0.1:1',NO_PROXY:'127.0.0.1',GEMINI_API_KEY:'WY-AGY-BACKGROUND-SYNTHETIC',GOOGLE_GEMINI_BASE_URL:`http://127.0.0.1:${address.port}`};
    await driver.open({executable:{path:executable!,version:'1.5.14'},cwd,env:home,extraArgs:antigravityArgs(join(root,'.gemini')),tier:'ask',model});
    await driver.startTurn({clientInputId:'fixture-real-background',text:'WY-ONLY LOCAL SYNTHETIC BACKGROUND FIXTURE',tier:'ask',model,effort:'high'});
    await until(()=>events.some(x=>x.event.type==='item.completed'&&x.event.itemType==='acpToolCall'&&(x.event.payload as any).rawOutput?.exit_code!==undefined),12000);
    const callEvents=events.filter(x=>x.event.type==='item.completed'&&x.event.itemType==='acpToolCall');
    const terminal=callEvents.find(x=>x.event.type==='item.completed'&&(x.event.payload as any).rawOutput?.exit_code!==undefined)!;

    await until(()=>events.some(x=>x.event.type==='turn.completed'),5000);
    const end=events.find(x=>x.event.type==='turn.completed')!;
    const progress=events.find(x=>x.event.type==='message.delta'&&JSON.stringify(x.event).includes('PROGRESS ONLY'))!;
    expect(progress).toBeDefined();
    expect(terminal.at).toBeGreaterThan(progress.at);
    expect((terminal.event as any).payload.rawOutput.exit_code).toBe(7);
    expect((terminal.event as any).payload.status).toBe('failed');
    expect(end.at).toBeGreaterThanOrEqual(terminal.at);
  } finally {
    await driver.close();server.closeAllConnections();server.close();
    await rm(root,{recursive:true,force:true});
  }
},30000);
