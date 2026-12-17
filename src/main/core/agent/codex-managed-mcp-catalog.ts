import {SOFTWARE_VERIFICATION_TIMEOUT_SECONDS} from '@shared/application-bridge';
import {z} from 'zod';
import {isAbsolute} from 'node:path';
import {canonicalJson,digest} from '../applications/manifest';
import {DriverError,type DriverOpenOptions} from './driver';

// Exact local 0.173.0 ListMcpServerStatusParams/Response generated offline.
// This is native catalogue observation, NOT provider/profile qualification,
// a bridge-process identity, a tool grant or proof of OS/native isolation.
export const codexManagedMcpCatalogVersion='0.173.0';
// The account application/connector surface is separate from configured
// local MCP servers and plugins. Keep it closed on governed host-only paths;
// the full actual catalogue must still independently confirm absence.
export const codexHostOnlyAppsDisabledConfig='features.apps=false';
export const codexHostOnlyBridgeEnvironment=Object.freeze({
  ELECTRON_RUN_AS_NODE:'1',ANTHROPIC_API_KEY:'',ANTHROPIC_AUTH_TOKEN:'',OPENAI_API_KEY:'',GEMINI_API_KEY:'',
});
export function codexHostOnlyBridgeConfig(name:string,command:string,args:readonly string[]){
  const environment=Object.entries(codexHostOnlyBridgeEnvironment).map(([key,value])=>key+'='+JSON.stringify(value)).join(',');
  return `mcp_servers.${name}={command=${JSON.stringify(command)},args=${JSON.stringify(args)},env={${environment}},enabled=true,required=true,default_tools_approval_mode="approve",startup_timeout_sec=30,tool_timeout_sec=${SOFTWARE_VERIFICATION_TIMEOUT_SECONDS}}`;
}
const toolName=z.string().regex(/^wy_[a-z0-9_]+$/).max(128);
const serverName=z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
const names=(xs:readonly string[])=>[...xs].sort();
const same=(a:readonly string[],b:readonly string[])=>JSON.stringify(names(a))===JSON.stringify(names(b));
const unique=(xs:readonly string[])=>new Set(xs).size===xs.length;
export type CodexManagedMcpExpectation={serverName:string;toolNames:readonly string[]};

/** Do not create/inject a bridge here. The host must already have supplied
 * the exact one registered local server and its own restricted tool list.
 * Ordinary Codex and managed static-transport-only observations are not
 * turned into this path by merely having an MCP server configured. */
export function codexManagedMcpExpectation(o:DriverOpenOptions,writer=false):CodexManagedMcpExpectation|undefined{
  if(o.managedMcpTools===undefined)return undefined;
  const tools=z.array(toolName).min(2).max(128).safeParse(o.managedMcpTools),required=z.array(serverName).length(1).safeParse(o.requiredMcpServers);
  const keys=Object.keys(o.mcpServers??{}),s=required.success?o.mcpServers?.[required.data[0]]:undefined;
  if(!o.managedContext||(!writer&&o.readOnly!==true)||(writer&&(o.readOnly===true||!o.nativeGitAuthor?.codex))||
    o.executable.version!==codexManagedMcpCatalogVersion||!tools.success||!required.success||
    !unique(tools.data)||!['wy_work_context','wy_work_input'].every(t=>tools.data.includes(t))||!same(keys,required.data)||
    !s||typeof s.command!=='string'||!isAbsolute(s.command)||!Array.isArray(s.args)||!s.args.every(a=>typeof a==='string')||
    o.projectContextMcp||o.browserMcp||o.claudeMcp||o.skillRoots?.length||o.plugins?.length||o.hostBusinessCli||(!writer&&o.codexCliPermissions))
    throw new DriverError('REJECTED','Codex 受管专用工具目录合同未核；不进入原生回合');
  return {serverName:required.data[0],toolNames:Object.freeze(names(tools.data))};
}

const row=z.object({name:z.string().min(1).max(256),environmentId:z.string().nullable().optional(),httpOrigin:z.string().nullable().optional(),pluginId:z.string().nullable().optional(),
  authStatus:z.enum(['unknown','unsupported','notLoggedIn','bearerToken','oAuth']),
  runtimeStatus:z.enum(['notStarted','starting','connected','authenticationRequired','failed','cancelled','disabled']).nullable().optional(),
  toolsError:z.string().nullable().optional(),resources:z.array(z.unknown()).max(128),resourceTemplates:z.array(z.unknown()).max(128),
  tools:z.record(z.string(),z.object({name:z.string(),inputSchema:z.record(z.string(),z.unknown())}).passthrough()),
}).passthrough();
const page=z.object({data:z.array(row).max(64),nextCursor:z.string().min(1).max(4096).nullable().optional()}).passthrough();
type CatalogPage=z.infer<typeof page>;
type CatalogRequest=(params:{threadId:string;detail:'full';limit:number;cursor?:string})=>Promise<unknown>;
function reject(reason:string):never{throw new DriverError('REJECTED','Codex 受管专用工具目录不可核：'+reason);}

function localServerMismatches(server:CatalogPage['data'][number]){
  const mismatches:string[]=[];
  for(const field of ['environmentId','httpOrigin','pluginId'] as const){
    const value=server[field];
    if(value!==null)mismatches.push(field+'='+(value===undefined?'missing':'present'));
  }
  if(server.authStatus!=='unsupported')mismatches.push('authStatus='+server.authStatus);
  if(server.resources.length)mismatches.push('resources='+server.resources.length);
  if(server.resourceTemplates.length)mismatches.push('resourceTemplates='+server.resourceTemplates.length);
  if(server.toolsError!=null)mismatches.push('toolsError=present');
  return mismatches;
}

/** Read the complete, unfiltered native thread catalogue. A per-server
 * lookup cannot prove absence of other servers. Treat an unknown envelope,
 * registration source, extra resource/server/tool, or pagination ambiguity
 * as a denial, without trying another endpoint or reconfiguring the native
 * process. Starting is a separate bounded wait state, not readiness. */
export async function observeCodexManagedMcpCatalog(threadId:string,expected:CodexManagedMcpExpectation,request:CatalogRequest,
  phase?:'open'|'before-turn'):Promise<
  {state:'waiting'}|{state:'ready';catalogDigest:string;toolCount:number}>{
  if(!threadId)reject('原生线程缺失');
  let cursor:string|undefined,found:CatalogPage['data'][number]|undefined;
  const seen=new Set<string>();
  for(let i=0;i<8;i++){
    const response=page.safeParse(await request({threadId,detail:'full',limit:32,...(cursor?{cursor}:{})}));
    if(!response.success)return reject('原生全量分页结构不明');
    const data=response.data;
    for(const s of data.data){
      if(found||s.name!==expected.serverName)reject('发现其他或重复的原生服务器');
      // The first candidate deliberately requires an explicitly reported
      // thread-wide local, non-plugin registration; null vs missing in a
      // future actual protocol must be independently qualified, not guessed.
      const mismatches=localServerMismatches(s);
      if(mismatches.length){
        // Log only structural differences. Native identifiers, origins,
        // resource names and error bodies can carry private values.
        const diagnostic=[...(phase?[phase]:[]),...mismatches].join(', ');
        reject('原专用本机服务器来源、能力或认证不符（'+diagnostic+'）');
      }
      const toolKeys=Object.keys(s.tools);
      if(toolKeys.length>128||toolKeys.some(key=>!expected.toolNames.includes(key)||s.tools[key].name!==key))reject('原生工具名称或声明不符');
      found=s;
    }
    const next=data.nextCursor;
    if(next===null||next===undefined)break;
    if(seen.has(next)||i===7)reject('原生目录分页未完整结束');
    seen.add(next);cursor=next;
  }
  if(!found)return reject('原专用服务器不在完整原生目录');
  if(found.runtimeStatus==='starting'||found.runtimeStatus==='notStarted')return {state:'waiting'};
  if(found.runtimeStatus!=='connected'||!same(Object.keys(found.tools),expected.toolNames))reject('原生服务器未连接或工具集合未精确确认');
  // Record only a digest of the observed tool definitions. This does not
  // attest the implementation or trusted host schema until separately
  // compared against a real approved source by a future qualification.
  let schemas:string;try{schemas=canonicalJson(expected.toolNames.map(name=>({name,schema:found!.tools[name].inputSchema})));}catch{return reject('原生工具定义不可核');}
  if(Buffer.byteLength(schemas,'utf8')>1024*1024)reject('原生工具定义超出可核范围');
  return {state:'ready',catalogDigest:digest(canonicalJson({schema:1,version:codexManagedMcpCatalogVersion,serverName:expected.serverName,schemas})),toolCount:expected.toolNames.length};
}
