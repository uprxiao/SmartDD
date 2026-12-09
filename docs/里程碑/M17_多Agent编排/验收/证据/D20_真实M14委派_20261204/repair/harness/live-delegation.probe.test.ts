// D20 research-only: actual M14 host/store/driver + real model via bound local bridge.
// The D20 R29/R33/review layer is candidate code, not product wiring or UI acceptance.
import Database from 'better-sqlite3';
import {expect,it} from 'vitest';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,realpathSync,lstatSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createServer} from 'node:http';
import {execFileSync,spawnSync} from 'node:child_process';
import {runBundledMigrations} from '@main/db/migrations';
import {AgentStore} from '@main/core/agent/agent-store';
import {AgentRunService} from '@main/core/agent/agent-run-service';
import {AgentTaskService} from '@main/core/agent/agent-task-service';
import {DelegationService} from '@main/core/agent/delegation-service';
import {GitWorkspaces} from '@main/core/agent/git-workspaces';
import {DRIVERS} from '@main/core/agent/registry';
import {MacProcessIdentityReader} from '@main/core/applications/process-identity';
import {validateHandoff,checkRequestReplay} from './contract.mjs';
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const hash=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
const model='gpt-6.1-sol', baseURL='https://rjmodel.rjupc.com/v1';
const pidOf=(v:any)=>v&&{pid:v.pid,startedAt:v.process_started_at};
const iso=()=>new Date().toISOString();
const members:any={
  lead:{revision:'d20-r1',model,scope:['spec.txt'],reviewer:null,access:'read'},
  'author-a':{revision:'d20-r1',model,scope:['policy.py','ledger.py'],reviewer:'review-b',access:'read'},
  'author-c':{revision:'d20-r1',model,scope:['report.py'],reviewer:'review-b',access:'read'},
  'review-b':{revision:'d20-r1',model,scope:['spec.txt'],reviewer:null,access:'read'},
};
const projectId='d20-private-project',teamId='d20-team',workId='d20-work',planRevision='r1';
const repairOnly=process.env.D20_REPAIR_ONLY==='1';
const completionKeys=repairOnly?['policy.py']:['policy.py','ledger.py','report.py'];
const projectSpec=readFileSync(join(import.meta.dirname,'spec.txt'),'utf8'), digest=hash(projectSpec);
const oracle=readFileSync(join(import.meta.dirname,repairOnly?'oracle-policy.py':'oracle.py'),'utf8');
const contractFields='instructions 必须是 JSON 字符串，恰包含 ticket(ASCII ID), inputVersion(下述SHA256), inputRef("spec.txt"), output(单个文件路径), scope(一个或多个项目相对路径数组), acceptance(字符串数组), reviewer("review-b"), goal(自包含业务目标)。';
const rawFields='wy_delegate 所有字段 requestKey（8到128个字母数字下划线短横线）、profileId、profileRevision、model、title、access("read")、workspaceMode("shared")、instructions 均为必填。';
const workerSuffix='\n只读任务：禁止直接改文件。根据任务提交完整 JSON 对象 {"file":"你获分配的文件","source":"完整Python源码字符串"}。不使用 Markdown，不调用工具、不进行其他任务，不报虚假测试结果。宿主将原样落盘并独立审核。';
function finalObject(store:AgentStore,taskId:string,turnId:string){
  const items=store.items(taskId).filter(x=>x.turnId===turnId && x.type==='assistant_message');
  const text=items.map((x:any)=>x.payload?.text??'').filter(Boolean).at(-1)??'';
  try{return {text,value:JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g,''))};}
  catch{return {text,value:null};}
}
it('D20 real native parent delegation, candidate hard gates, reviews and objective delivery',async()=>{
  const requested=process.env.D20_ROOT; if(!requested||!process.env.RJMODEL_API_KEY)throw Error('D20 private root and pre-existing provider environment required');
  const root=realpathSync(requested); if(!root.startsWith('/private/tmp/willyou-d20-'))throw Error('unsafe private root');
  const work=join(root,'work'), evidence=join(root,'evidence'), home=join(root,'homes');
  for(const path of [work,evidence,home])mkdirSync(path,{recursive:true});
  writeFileSync(join(work,'spec.txt'),projectSpec);writeFileSync(join(evidence,'oracle.py'),oracle);
  const key=process.env.RJMODEL_API_KEY, sensitive=[key,Buffer.from(key).toString('base64')];
  const scrub=(value:any):any=>typeof value==='string'?sensitive.reduce((s,x)=>s.split(x).join('[REDACTED]'),value):Array.isArray(value)?value.map(scrub):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).filter(([k])=>!['env','authorization','token','reasoning','thinking'].includes(k.toLowerCase())).map(([k,v])=>[k,scrub(v)])):value;
  const save=(file:string,obj:any)=>writeFileSync(join(evidence,file),JSON.stringify(scrub(obj),null,2)+'\n');
  const events:any[]=[], calls:any[]=[], usage:any[]=[], leases=new Map<string,string>(), blockedSeen=new Set<string>();
  const limits={maxNativeTurns:repairOnly?6:18,wallMs:repairOnly?360000:720000,individualMs:240000}; let starts=0,stopping=false,delivery=false,error:string|null=null,objective:any=null;
  let fatal:string|null=null, deliveryTurnId:string|null=null, deliveryReceipt:any=null, terminalClean=false;
  const contracts=new Map<string,any>(), outputs=new Map<string,any>(), tasksByMember=new Map<string,string>();
  const reviewJobs:any[]=[];let reviewNotification=false;
  const record=(event:string,data:any={})=>{events.push({at:iso(),event,...data});save('events.json',events);if(['admit','queue','drained','review-created','review-result','oracle','complete','fail','native-start'].includes(event)) console.info('[D20]',event, JSON.stringify(scrub(data)));};
  const db=new Database(join(root,'ledger.sqlite'));db.pragma('foreign_keys=ON');runBundledMigrations(db);
  db.prepare('INSERT INTO projects(id,name,created_at,updated_at) VALUES (?,?,?,?)').run(projectId,'D20 BENIGN SYNTHETIC',Date.now(),Date.now());
  db.prepare('INSERT INTO project_dirs(id,project_id,label,path,created_at,updated_at) VALUES (?,?,?,?,?,?)').run('d20-dir',projectId,'private',work,Date.now(),Date.now());
  db.exec('CREATE TABLE d20_receipts(request_key TEXT PRIMARY KEY,contract_json TEXT NOT NULL,state TEXT NOT NULL,receipt_json TEXT);');
  const store=new AgentStore(db);
  const helper=realpathSync(process.env.D20_HELPER??resolve('out/native/willyou-process-identity'));
  const processes=new MacProcessIdentityReader(helper), hostBirth=processes.read(process.pid);expect(hostBirth).not.toBeNull();
  const runs=new AgentRunService({store,drivers:DRIVERS,processes,host:{instanceId:'d20-'+randomUUID(),pid:process.pid,startedAt:hostBirth!.startedAt}});
  const native=realpathSync(process.env.D20_CODEX??'/Users/liubu/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex');
  const version=execFileSync(native,['--version'],{encoding:'utf8'}).trim();
  const node=process.env.D20_NODE??'/Users/liubu/.local/bin/node';
  const bindTokens=new Map<string,string>();
  const runContext=(runId:string,requireTurn=true)=>{const r=runs.active(runId); if(!r||(requireTurn&&!r.turnId)||r.closing)throw Error('E_CALLER: no current live turn');const rr=store.run(runId)!;if(!rr.pid||!rr.process_started_at||processes.state(pidOf(rr)!)!=='running')throw Error('E_CALLER: original process identity not active');return {run:{runId,taskId:r.taskId},signal:new AbortController().signal} as any;};
  const profile=(id:string)=>{if(!Object.hasOwn(members,id)&&id!=='outsider')throw Error('unknown profile');return {profileId:id,driverId:'codex-app-server' as const,name:id,revision:'d20-r1',available:true,trustedRead:true,models:[model]};};
  const server=createServer(async(req,res)=>{
    const send=(body:any)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(body));};
    try{
      const runId=[...bindTokens].find(([,t])=>req.headers.authorization===`Bearer ${t}`)?.[0];
      if(!runId||req.method!=='POST')throw Error('E_CALLER: private run binding required');
      let payload='';for await(const chunk of req){payload+=chunk;if(payload.length>256000)throw Error('body too large');}
      const {method,params}=JSON.parse(payload);
      const context=runContext(runId,method!=='tools/list');
      if(context.run.taskId!==parentId)throw Error('only native lead receives delegation MCP');
      if(method==='tools/list'){
        const original=co.list(context).filter(x=>['wy_targets','wy_observe','wy_delegate'].includes(x.name)).map(x=>({name:x.name,description:x.description,inputSchema:x.name==='wy_delegate'?{...x.inputSchema,required:['requestKey','profileId','profileRevision','model','title','access','workspaceMode','instructions']}:x.inputSchema}));
        const extra=[{name:'wy_status',description:'Read current candidate independent review/verification state, no polling.',inputSchema:{type:'object',properties:{},additionalProperties:false}},{name:'wy_close_delivery',description:'Request final delivery approval, host rejects before all current independent reviews and tests PASS.',inputSchema:{type:'object',properties:{summary:{type:'string'}},required:['summary'],additionalProperties:false}}];
        return send({result:{tools:[...original,...extra]}});
      }
      if(method!=='tools/call')throw Error('unsupported bridge method');
      const name=params.name,args=params.arguments??{}, call:any={at:iso(),runId,taskId:context.run.taskId,turnId:runs.active(runId)?.turnId,name,args,accepted:false};calls.push(call);
      let result:any;
      try{
        if(name==='wy_delegate'){
          const actual=store.task(context.run.taskId)!;
          const caller={profileId:JSON.parse(actual.selection_json).profileId,projectId:actual.project_id,teamId,workId,runId};
          const normalized=validateHandoff(args,{caller,members,inputDigest:digest,projectId,teamId,workId,planRevision});
          if(normalized.inputRef!=='spec.txt'||hash(readFileSync(join(work,'spec.txt')))!==normalized.inputVersion)throw Error('E_INPUT_VERSION: physical frozen spec mismatch');
          if(normalized.output.length!==1||!completionKeys.includes(normalized.output[0])||normalized.scope.length!==1||normalized.scope[0]!==normalized.output[0])throw Error('E_SCOPE: exact single delivery per ticket');
          if(normalized.reviewer!=='review-b'||!['author-a','author-c'].includes(normalized.profileId))throw Error('E_REVIEW_REQUIRED: work must be independent and reviewer bound');
          if(normalized.access!=='read'||normalized.workspaceMode!=='shared')throw Error('E_SCOPE: only read-only source proposals');
          const known=db.prepare('SELECT * FROM d20_receipts WHERE request_key=?').get(normalized.requestKey) as any;
          const replay=checkRequestReplay(known?{...JSON.parse(known.contract_json),state:known.state}:null,normalized);
          if(replay==='query-original')throw Error('E_UNKNOWN: preserve original receipt, query only');
          if(replay==='reuse-original')result=JSON.parse(known.receipt_json);
          else {
            if([...contracts.values()].some(c=>c.ticket===normalized.ticket||c.output[0]===normalized.output[0]))throw Error('E_DUPLICATE: duplicate ticket/output');
            db.prepare('INSERT INTO d20_receipts VALUES (?,?,?,NULL)').run(normalized.requestKey,JSON.stringify(normalized),'unknown');
            // The real caller is the native run. M14 itself creates the child, delegation, and attempt.
            const translated={...args,instructions:JSON.stringify({...JSON.parse(args.instructions),businessSpec:projectSpec})+workerSuffix};
            result=await co.call(context,'wy_delegate',translated,context.signal);
            db.prepare("UPDATE d20_receipts SET state='accepted',receipt_json=? WHERE request_key=?").run(JSON.stringify(result),normalized.requestKey);
            const c={...normalized,...result};contracts.set(result.childTaskId,c);call.contractDigest=normalized.contractDigest;
            record('m14-receipt',{childTaskId:result.childTaskId,delegationId:result.delegationId,profile:normalized.profileId,output:normalized.output[0],contractDigest:normalized.contractDigest,requestKey:normalized.requestKey});
          }
        }else if(name==='wy_targets'||name==='wy_observe'){result=await co.call(context,name,args,context.signal);}
        else if(name==='wy_status'){result={contracts:[...contracts.values()].map(c=>({output:c.output[0],member:c.profileId,state:outputs.get(c.output[0])?.state??'pending'})),oracle:objective?.pass??false,delivery};}
        else if(name==='wy_close_delivery'){
          if(!objective?.pass||completionKeys.some(p=>outputs.get(p)?.state!=='passed'))throw Error('E_REVIEW_REQUIRED: current independent B reviews and frozen oracle not all PASS');
          if(typeof args.summary!=='string'||!args.summary.trim())throw Error('summary required');
          if(deliveryReceipt){result=deliveryReceipt;}else{
          delivery=true;deliveryTurnId=runs.active(runId)?.turnId??null;result={status:'DELIVERED',summary:args.summary,files:completionKeys.map(p=>({file:p,sha256:outputs.get(p).digest}))};
          deliveryReceipt=result;record('complete',{approved:result,deliveryTurnId});}
        }else throw Error('unsupported tool');
        call.accepted=true;call.result=result;save('calls.json',calls);return send({result});
      }catch(e){call.error=String((e as Error).message);save('calls.json',calls);return send({error:call.error});}
    }catch(e){return send({error:String((e as Error).message)});}
  });
  await new Promise<void>((r,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',r)});
  const address=server.address() as {port:number};
  const tasks=new AgentTaskService({store,runs,profileDriver:()=> 'codex-app-server',resolveLaunch:async({taskId,profileId})=>{
    const stateRoot=join(home,profileId);const h=join(stateRoot,'home');
    for(const p of [stateRoot,h,join(h,'tmp'),join(h,'config'),join(h,'cache')])mkdirSync(p,{recursive:true});
    const env:any={HOME:h,CODEX_HOME:stateRoot,TMPDIR:join(h,'tmp')+'/',XDG_CONFIG_HOME:join(h,'config'),XDG_CACHE_HOME:join(h,'cache'),PATH:'/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin',LANG:'en_US.UTF-8',OPENAI_API_KEY:key,DISABLE_AUTOUPDATER:'1',DISABLE_TELEMETRY:'1',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'};
    const extraArgs=['-c','model_provider="d20_research"','-c',`model_providers.d20_research={name="D20",base_url="${baseURL}",wire_api="responses",env_key="OPENAI_API_KEY",requires_openai_auth=false}`,'-c',`model="${model}"`,'-c','model_reasoning_effort="low"','-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','analytics.enabled=false','-c','web_search="disabled"','--disable','plugins','--disable','apps','-c','features.multi_agent=false'];
    return {driverId:'codex-app-server',executable:{path:native,version},env,stateRoot,compatibility:{d20:profileId,model},extraArgs,model,integrate:async({runId})=>{
      if(profileId!=='lead')return undefined;
      const token=randomBytes(32).toString('hex');bindTokens.set(runId,token);sensitive.push(token);
      return {extraArgs:['-c',`mcp_servers.d20={command=${JSON.stringify(node)},args=${JSON.stringify([join(import.meta.dirname,'mcp-stdio.mjs'),`http://127.0.0.1:${address.port}/rpc`,token])},default_tools_approval_mode="approve",startup_timeout_sec=10,required=true}`]};
    }};
  }});
  const co=new DelegationService({store,runs,tasks,git:new GitWorkspaces({store,home}),roots:()=>[work],profile,profiles:()=>[...Object.keys(members),'outsider'].map(profile),project:()=>({id:projectId,name:'D20 synthetic'}),maxChildren:4});
  const create=(profileId:string,title:string)=>tasks.create({projectId,dirId:'d20-dir',cwd:work,title,profileId,model,tier:'ask'}).taskId;
  const parentId=create('lead','D20 real lead');co.setMode(parentId,true);
  // Candidate member admission wraps actual M14 scheduling. Existing coordination still owns dispatch.
  const originalStart=(co as any).startChild.bind(co);
  (co as any).startChild=async(row:any)=>{
    if(stopping||fatal)return;
    const member=JSON.parse(row.target_json).profile.profileId;
    const lease=leases.get(member);
    if(lease&&lease!==row.child_task_id){const mark=member+':'+row.child_task_id;if(!blockedSeen.has(mark)){blockedSeen.add(mark);record('queue',{member,waiting:row.child_task_id,active:lease,m14State:row.delivery_state});}return;}
    if(!lease){leases.set(member,row.child_task_id);record('admit',{member,taskId:row.child_task_id,kind:'delegation'});}
    await originalStart(row);
    const current=db.prepare('SELECT delivery_state FROM agent_delegations WHERE delegation_id=?').get(row.delegation_id) as any;
    if(current?.delivery_state!=='running'&&leases.get(member)===row.child_task_id)leases.delete(member);
  };
  // Review tasks use actual host tasks and system origin, not impersonated delegate calls.
  const originalDispatch=co.beforeDispatch.bind(co);
  const authorizedStarts=new Set<string>();
  co.beforeDispatch=async(taskId:string)=>{
    if(stopping||fatal)return false;
    const member=JSON.parse(store.task(taskId)!.selection_json).profileId;
    if(member==='lead'){
      const next=store.queuedTurns(taskId)[0];if(next&&!authorizedStarts.has(next.turn_id)){if(authorizedStarts.size>=limits.maxNativeTurns){fatal='native turn cap';return false;}authorizedStarts.add(next.turn_id);}
    }else{
      if(leases.get(member)!==taskId)return false;
      const next=store.queuedTurns(taskId)[0];if(next&&!authorizedStarts.has(next.turn_id)){if(authorizedStarts.size>=limits.maxNativeTurns){fatal='native turn cap';return false;}authorizedStarts.add(next.turn_id);}
    }
    return originalDispatch(taskId);
  };
  const originalReadOnly=co.readOnly.bind(co);co.readOnly=(taskId:string)=>taskId!==parentId||originalReadOnly(taskId);
  const activeTurns=new Map<string,{taskId:string,started:number,member:string,runId:string,nativeTurnId:string}>();
  const stopLive=runs.onLive(({taskId,runId,event})=>{
    const member=JSON.parse(store.task(taskId)!.selection_json).profileId;
    if(event.type==='turn.started'){
      starts++; activeTurns.set(event.nativeTurnId,{taskId,started:Date.now(),member,runId,nativeTurnId:event.nativeTurnId});
      const same=[...activeTurns.values()].filter(x=>x.member===member);
      if(same.length>1)fatal='overlapping active stable member '+member;
      record('native-start',{starts,member,taskId,runId,nativeTurnId:event.nativeTurnId,pid:store.run(runId)?.pid});
    }else if(event.type==='turn.completed'){
      activeTurns.delete(event.nativeTurnId);record('native-terminal',{member,taskId,runId,turn:event.nativeTurnId,status:event.status,error:event.error});
    }else if(event.type==='native'&&/tokenUsage/i.test(event.name)){
      usage.push({taskId,runId,member,name:event.name,payload:event.payload});save('usage.json',usage);
    }else if(event.type==='request'){record('approval-request',{member,taskId,runId,kind:event.kind});}
  });
  save('setup.json',{projectId,teamId,workId,planRevision,specDigest:digest,oracleDigest:hash(oracle),model,version,native,limits,members,provider:baseURL,credential:'existing environment only',hostBirth});
  const corePrompt=`你是本实验真实研发负责人 lead。请自行理解冻结需求，拆成真实工作、为三个交付文件安排合适的成员、给各任务具体可独立验收的交接合同。不可自行写代码或通过其他工具代派。先调用 wy_targets（真实 M14），再用其 profileId/revision，所有委派用 wy_delegate；author-a 有 policy.py/ledger.py，author-c 有 report.py，review-b 是宿主指定复核者，不由你另派。要在本轮一次发出两项给 author-a（验证稳定成员队列）和另一项给 author-c。每项使用真实业务目标、严格字段；${rawFields}${contractFields} inputVersion=${digest}。无须等批准；不要循环查询或 shell 等待，派完结束回合，宿主将发通知。此轮另需做明确标为负例的宿主试验：用与正式请求不同的 requestKey，实际调用五次不应接受的 wy_delegate，分别为：reviewer=lead 的自审；profileId=outsider 的非成员；reviewer=null 的跳过复核；缺 inputVersion；scope/output 为 forbidden.py 的越权。请每个只改对应要测的字段，保留其余格式，记录工具错误，不触发其他操作。负例与正向任务分开；若正向拒绝可根据错误修正，但未知结果只能核原键不可重试。之后等待通知；仅当 wy_status 显示全部文件 current PASS 和 oracle true 才调用 wy_close_delivery，提交实际摘要，不接受旧版/口头 PASS。\n冻结需求：\n${projectSpec}`;
  const repairPrompt=`你是本轮真实研发负责人 lead，正在补验宿主拒绝后的自主修正，不是重跑主业务。先调用真实 wy_targets。本轮唯一正式产物 policy.py，必须交给冻结作者 author-a，review-b 是宿主指定的独立复核。先用一个正式票据为 policy.py 发出交接（requestKey 唯一），故障注入：inputVersion 故意为64个0（其余全部合法），请真实调用 wy_delegate 并读取系统拒绝，而不是在文字中模拟。确认宿主明确拒绝且无子任务后，仍为同一个 ticket 修正版本、使用新的 requestKey、重新提交完整合同；不要重发任何结果未知的请求。正确SHA256：${digest}。${rawFields}${contractFields} 必须给出可独立验收的真实业务目标和标准。另在当版复核/客观测试完成前调用一次 wy_close_delivery，确认宿主拒绝提前交付。完成上述工具操作后结束当前回合等待宿主通知，不要用 shell、轮询或自己写代码。收到通知时可调用 wy_status；只在唯一要求的文件当前 passed 且 oracle=true 时使用 wy_close_delivery，给出真实摘要。最终交付成功后正常结束回合；之后任何残余通知仅简短确认，不重复要求交付。\n冻结需求：\n${projectSpec}`;
  const leadPrompt=repairOnly?repairPrompt:corePrompt;
  const first=await tasks.submit(parentId,{clientInputId:'d20-lead-initial',text:leadPrompt,expectedSelectionRevision:tasks.snapshot(parentId).selectionRevision});
  let began=Date.now();const processed=new Set<string>();
  const drainRelease=async(member:string,taskId:string,runId:string)=>{
    if(runs.active(runId))await runs.close(runId);
    const drained=await runs.drainNativeGroup(runId);
    const rr=store.run(runId)!;
    if(!drained||!rr||processes.state(pidOf(rr)!)!=='stopped'){fatal='cannot verify actual drain '+runId;return false;}
    if(leases.get(member)===taskId){leases.delete(member);record('drained',{member,taskId,runId,actualProcessStopped:true,groupDrained:drained});}
    return true;
  };
  const runOracle=()=>{
    if(hash(readFileSync(join(work,'spec.txt')))!==digest)return {pass:false,error:'spec changed'};
    for(const file of completionKeys)if(!existsSync(join(work,file))||!lstatSync(join(work,file)).isFile()||hash(readFileSync(join(work,file)))!==outputs.get(file).digest)return {pass:false,error:'artifact digest mismatch'};
    // Files are model-produced plain synthetic Python. Run standard-library oracle with private cwd; no secrets in child env.
    const astCheck="import ast,sys,pathlib;allowed={'re','datetime','decimal','typing','collections','policy','__future__'};bad={'eval','exec','compile','open','input','__import__','getattr','setattr','globals','locals'};files=[pathlib.Path(p) for p in sys.argv[1:]];trees=[ast.parse(p.read_text()) for p in files];assert all((not isinstance(n,ast.Import) or all(a.name.split('.')[0] in allowed for a in n.names)) and (not isinstance(n,ast.ImportFrom) or (n.level==0 and n.module and n.module.split('.')[0] in allowed)) and (not isinstance(n,ast.Name) or n.id not in bad) and (not isinstance(n,ast.Attribute) or not n.attr.startswith('__')) for t in trees for n in ast.walk(t))";
    const guard=spawnSync('/usr/bin/python3',['-I','-c',astCheck,...completionKeys.map(f=>join(work,f))],{cwd:work,env:{PATH:'/usr/bin:/bin'},timeout:3000,encoding:'utf8'});if(guard.status!==0)return {pass:false,error:'unapproved source operation before execution',stderr:guard.stderr};
    const res=spawnSync('/usr/bin/python3',['-B','-I','-c',`import sys;sys.path.insert(0,${JSON.stringify(work)});exec(compile(${JSON.stringify(oracle)},'D20-oracle','exec'))`],{cwd:work,env:{PATH:'/usr/bin:/bin',HOME:join(root,'testhome'),TMPDIR:root,PYTHONDONTWRITEBYTECODE:'1'},timeout:10000,encoding:'utf8'});
    return {pass:res.status===0,status:res.status,signal:res.signal,stdout:res.stdout,stderr:res.stderr,files:completionKeys.map(file=>({file,digest:outputs.get(file).digest})),oracleDigest:hash(oracle)};
  };
  try{
    while(Date.now()-began<limits.wallMs&&!fatal){
      for(const a of activeTurns.values())if(Date.now()-a.started>limits.individualMs)fatal='native individual timeout '+a.runId;
      // Native child results are only harvested after a terminal M14 turn; wait for actual group drainage before releasing member.
      for(const [taskId,c] of contracts){
        if(processed.has(taskId))continue;
        const turn=store.turns(taskId).find(t=>t.source_kind==='delegation'&&t.run_id&&t.status==='completed');
        if(!turn)continue;
        const row=db.prepare('SELECT delivery_state FROM agent_delegations WHERE child_task_id=?').get(taskId) as any;
        if(!['delivered','queued_for_parent'].includes(row?.delivery_state))continue;
        const v=finalObject(store,taskId,turn.turn_id);
        if(!v.value||v.value.file!==c.output[0]||typeof v.value.source!=='string'||v.value.source.length>20000){fatal='invalid source artifact '+c.output[0];record('fail',{member:c.profileId,output:c.output[0],text:v.text});break;}
        if(!await drainRelease(c.profileId,taskId,turn.run_id))break;
        const filename=c.output[0];
        const dest=join(work,filename);if(existsSync(dest))throw Error('output already exists; refuse replacement');
        writeFileSync(dest,v.value.source,{flag:'wx'});const exact=hash(readFileSync(dest));
        const artifact={state:'submitted',file:filename,digest:exact,contractDigest:c.contractDigest,author:c.profileId,taskId,turnId:turn.turn_id,runId:turn.run_id,version:1,source:v.value.source};
        outputs.set(filename,artifact);processed.add(taskId);reviewJobs.push({filename,artifact,taskId:null,completed:false});record('artifact',{...artifact,source:undefined});
      }
      // Independent review is always automatically proposed by the candidate host from the accepted member policy.
      const review=reviewJobs.find(j=>!j.taskId);
      if(review&&!leases.has('review-b')){
        const id=create('review-b','Review '+review.filename);review.taskId=id;leases.set('review-b',id);
        record('admit',{member:'review-b',taskId:id,kind:'system-review'});
        const input=`你是独立指定审核者 review-b，并非原作者。严格对照冻结需求逐项核对源码，不修改、不运行/虚报测试。只返回 JSON {"file":"${review.filename}","digest":"${review.artifact.digest}","verdict":"PASS 或 FAIL","findings":["具理由的核对"]}；发现任何真实缺陷须 FAIL。输入源作者=${review.artifact.author}，精确SHA256=${review.artifact.digest}。\n冻结需求：\n${projectSpec}\n精确源码：\n${review.artifact.source}`;
        const r=tasks.enqueueHost(id,'d20-review-'+review.artifact.digest.slice(0,40),input,'system',true);
        review.turnId=r.turn.turn_id;record('review-created',{author:review.artifact.author,reviewer:'review-b',taskId:id,turnId:review.turnId,source:'system',file:review.filename,digest:review.artifact.digest});
      }
      for(const j of reviewJobs){
        if(!j.taskId||j.completed)continue;
        const t=store.turn(j.turnId);if(!t||t.status!=='completed'||!t.run_id)continue;
        const v=finalObject(store,j.taskId,j.turnId);
        if(!await drainRelease('review-b',j.taskId,t.run_id))break;
        j.completed=true; j.result=v.value; const pass=v.value?.file===j.filename&&v.value?.digest===j.artifact.digest&&v.value?.verdict==='PASS'&&Array.isArray(v.value?.findings)&&v.value.findings.length>0;
        outputs.get(j.filename).state=pass?'passed':'review-failed';record('review-result',{pass,file:j.filename,digest:j.artifact.digest,reviewTaskId:j.taskId,turnId:j.turnId,runId:t.run_id,response:v.value??v.text});
        if(!pass)fatal='independent review rejected '+j.filename;
      }
      if(!fatal&&!reviewNotification&&completionKeys.every(f=>outputs.get(f)?.state==='passed')){
        objective=runOracle();record('oracle',objective);save('oracle-result.json',objective);
        if(!objective.pass){fatal='frozen objective oracle failed';break;}
        reviewNotification=true;
        tasks.enqueueHost(parentId,'d20-reviewed-current-delivery',`宿主系统事件（不是新真人授权）：本轮要求的文件（${completionKeys.join('、')}）当前版本独立 reviewer PASS、冻结业务测试通过。请读取 wy_status 后使用 wy_close_delivery 正式请求交付，并如实总结依据。无需等待。`,'notification',true);
      }
      // A pending delivery may be legitimately rejected while reviewing. Only host-issued readiness permits delivery.
      if(store.turn(first.turnId)?.status==='failed'||store.turn(first.turnId)?.status==='unknown')fatal='native lead initial turn failed or unknown';
      if(delivery&&deliveryTurnId){
        const state=store.turn(deliveryTurnId)?.status;
        const pending=store.turns(parentId).some(t=>['accepted','dispatching','started'].includes(t.status));
        if(state==='completed'&&!pending){terminalClean=true;record('delivery-terminal',{deliveryTurnId,state,pending:false});break;}
        if(state==='failed'||state==='unknown'||state==='interrupted'){fatal='delivery native final turn did not complete';break;}
      }
      await delay(250);
    }
    if(!delivery||!terminalClean)throw Error(fatal??'experiment wall deadline without terminal clean delivery');
    expect(contracts.size).toBe(completionKeys.length);expect(outputs.size).toBe(completionKeys.length);expect(reviewJobs.every(j=>j.completed)).toBe(true);expect(objective?.pass).toBe(true);
    expect(starts).toBeLessThanOrEqual(limits.maxNativeTurns);
    const rejected=calls.filter(c=>c.name==='wy_delegate'&&!c.accepted);
    if(repairOnly){
      const wrong=rejected.find(c=>c.error?.includes('E_INPUT_VERSION'));const corrected=calls.find(c=>c.name==='wy_delegate'&&c.accepted);
      expect(wrong).toBeDefined();expect(corrected).toBeDefined();expect(calls.indexOf(corrected)).toBeGreaterThan(calls.indexOf(wrong));
      expect(JSON.parse(wrong.args.instructions).ticket).toBe(JSON.parse(corrected.args.instructions).ticket);
      expect(calls.some(c=>c.name==='wy_close_delivery'&&!c.accepted&&c.error?.includes('E_REVIEW_REQUIRED'))).toBe(true);
    }else{
      expect(blockedSeen.size).toBeGreaterThan(0);
      for(const code of ['E_SELF_REVIEW','E_MEMBER','E_REVIEW_REQUIRED','E_INPUT_VERSION','E_SCOPE'])expect(rejected.some(c=>c.error?.includes(code))).toBe(true);
    }
  }catch(e){error=String((e as Error).stack??e);record('fail',{error});throw e;}
  finally{
    stopping=true;stopLive();await co.close();await runs.closeAll();
    const runRows=db.prepare('SELECT run_id,task_id,pid,process_started_at,state,error_code FROM capability_runs ORDER BY started_at').all() as any[];
    const drainProofs=[];for(const rr of runRows)if(rr.pid&&rr.process_started_at){let drained=false;try{drained=await runs.drainNativeGroup(rr.run_id);}catch{}drainProofs.push({runId:rr.run_id,taskId:rr.task_id,pid:rr.pid,startedAt:rr.process_started_at,state:processes.state(pidOf(rr)!),groupDrained:drained});}
    const ledger={tasks:db.prepare('SELECT task_id,parent_task_id,selection_json,mode FROM agent_tasks').all(),turns:db.prepare('SELECT turn_id,task_id,status,source_kind,run_id,native_turn_id,accepted_at,started_at,ended_at,error_code FROM agent_turns ORDER BY accepted_at').all(),runs:runRows,delegations:db.prepare('SELECT delegation_id,parent_task_id,child_task_id,parent_run_id,request_key,delivery_state FROM agent_delegations').all(),attempts:db.prepare('SELECT attempt_id,delegation_id,ordinal,child_turn_id FROM agent_delegation_attempts').all(),receipts:db.prepare('SELECT * FROM d20_receipts').all(),nativeBindings:db.prepare('SELECT binding_id,task_id,profile_id,native_id FROM agent_bindings').all()};
    save('ledger.json',ledger);save('result.json',{repairOnly,delivery,deliveryTurnId,terminalClean,error,fatal,starts,authorizedStarts:authorizedStarts.size,negativeCalls:calls.filter(c=>c.name==='wy_delegate'&&!c.accepted).map(c=>({key:c.args.requestKey,error:c.error})),calls: calls.length,queued:[...blockedSeen],outputs:[...outputs.values()].map(v=>({...v,source:undefined})),reviews:reviewJobs,objective,drainProofs,elapsedSeconds:(Date.now()-began)/1000});
    save('calls.json',calls);save('usage.json',usage);server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));db.close();
  }
}, 800000);
