import {describe,expect,it,vi} from 'vitest';
import {codexHostOnlyBridgeConfig,codexManagedMcpExpectation,observeCodexManagedMcpCatalog,type CodexManagedMcpExpectation} from './codex-managed-mcp-catalog';
import {compileManagedContext} from './managed-context';
import type {DriverOpenOptions} from './driver';

// Scripted native catalogue shapes from the exact offline 0.173.0 schema.
// No App Server, tool launch, provider call or real profile qualification.
const names=['wy_work_context','wy_work_input'];
const expectation:CodexManagedMcpExpectation={serverName:'wy_fixture_bridge',toolNames:names};
const scope=compileManagedContext({soul:'Synthetic role',scope:'Only a fixture',sop:'Read fixture context',common:'No effects'});
const options:DriverOpenOptions={executable:{path:'/fixture/codex',version:'0.173.0'},cwd:'/fixture',env:{},tier:'ask',readOnly:true,managedContext:scope,
  requiredMcpServers:[expectation.serverName],managedMcpTools:names,mcpServers:{[expectation.serverName]:{command:'/fixture/fixed-bridge',args:[]}}};
function server(overrides:Record<string,unknown>={}){
  return {name:expectation.serverName,environmentId:null,httpOrigin:null,pluginId:null,authStatus:'unsupported',runtimeStatus:'connected',toolsError:null,resources:[],resourceTemplates:[],
    tools:Object.fromEntries(names.map(name=>[name,{name,inputSchema:{type:'object',properties:{}}}])),...overrides};
}
const read=(data:unknown[],nextCursor:string|null=null)=>({data,nextCursor});

describe('strict managed Codex native catalogue contract (scripted protocol only)',()=>{
  it('does not affect ordinary paths and requires an explicit exact one local host bridge contract for the pinned version',()=>{
    expect(codexManagedMcpExpectation({...options,managedMcpTools:undefined})).toBeUndefined();
    expect(codexManagedMcpExpectation(options)).toEqual(expectation);
    for(const bad of [{readOnly:false},{managedContext:undefined},{executable:{...options.executable,version:'0.174.0'}},
      {requiredMcpServers:[]},{requiredMcpServers:['wy_fixture_bridge','other']},{managedMcpTools:['wy_work_context','wy_work_context']},
      {managedMcpTools:['wy_work_context','ordinary_tool']},{mcpServers:{other:{command:'/fixture/other',args:[]}}},
      {mcpServers:{[expectation.serverName]:{command:'relative',args:[]}}},{projectContextMcp:{name:'other',command:'/fixture/other',args:[]}}])
      expect(()=>codexManagedMcpExpectation({...options,...bad})).toThrow('目录合同未核');
  });
  it('reads the entire unfiltered same-thread catalogue and records safe exact names/schema digest, not qualification',async()=>{
    const query=vi.fn().mockResolvedValueOnce(read([server()],'next')).mockResolvedValueOnce(read([]));
    const result=await observeCodexManagedMcpCatalog('thread-fixture',expectation,query);
    expect(result).toMatchObject({state:'ready',catalogDigest:expect.stringMatching(/^[a-f0-9]{64}$/),toolCount:2});
    expect(query.mock.calls).toEqual([[{threadId:'thread-fixture',detail:'full',limit:32}],[{threadId:'thread-fixture',detail:'full',limit:32,cursor:'next'}]]);
    const changed=server({tools:{wy_work_input:{name:'wy_work_input',inputSchema:{type:'object',properties:{extra:{type:'string'}}}},wy_work_context:{name:'wy_work_context',inputSchema:{type:'object',properties:{}}}}});
    const other=await observeCodexManagedMcpCatalog('thread-fixture',expectation,async()=>read([changed]));
    expect(other).toMatchObject({state:'ready'});expect(other).not.toEqual(result);
  });
  it.each([
    ['extra server',()=>read([server(),server({name:'other'})])],
    ['missing server',()=>read([])],
    ['duplicate server',()=>read([server(),server()])],
    ['remote origin',()=>read([server({httpOrigin:'http://127.0.0.1'})])],
    ['plugin',()=>read([server({pluginId:'another'})])],
    ['environment scoped',()=>read([server({environmentId:'other-environment'})])],
    ['unknown identity',()=>read([server({environmentId:undefined})])],
    ['unknown auth',()=>read([server({authStatus:'unknown'})])],
    ['extra resource',()=>read([server({resources:[{}]})])],
    ['tool error',()=>read([server({toolsError:'fixture error'})])],
    ['unverified empty tool error',()=>read([server({toolsError:''})])],
    ['cached tools with failed runtime',()=>read([server({runtimeStatus:'failed'})])],
    ['unknown connected state',()=>read([server({runtimeStatus:null})])],
    ['missing tool',()=>read([server({tools:{wy_work_context:{name:'wy_work_context',inputSchema:{}}}})])],
    ['extra tool',()=>read([server({tools:{...(server().tools as object),wy_other:{name:'wy_other',inputSchema:{}}}})])],
    ['tool identity mismatch',()=>read([server({tools:{...(server().tools as object),wy_work_input:{name:'other',inputSchema:{}}}})])],
    ['tool schema omitted',()=>read([server({tools:{...(server().tools as object),wy_work_input:{name:'wy_work_input'}}})])],
    ['wrong page envelope',()=>({records:[server()]})],
  ] as const)('rejects %s, never derives qualification from a nonempty tool map',async(_label,response)=>{
    await expect(observeCodexManagedMcpCatalog('thread-fixture',expectation,async()=>response())).rejects.toThrow('目录不可核');
  });
  it('distinguishes local metadata mismatches without exposing their native values',async()=>{
    const supplied=server({environmentId:undefined,httpOrigin:'private-origin',pluginId:'private-plugin',
      authStatus:'bearerToken',resources:[{name:'private-resource'}],resourceTemplates:[{}],toolsError:'private-error'});
    await expect(observeCodexManagedMcpCatalog('thread-fixture',expectation,async()=>read([supplied]),'open')).rejects.toMatchObject({
      code:'REJECTED',
      message:'Codex 受管专用工具目录不可核：原专用本机服务器来源、能力或认证不符（open, environmentId=missing, httpOrigin=present, pluginId=present, authStatus=bearerToken, resources=1, resourceTemplates=1, toolsError=present）',
    });
    const environment=server({environmentId:'private-environment',toolsError:undefined});
    await expect(observeCodexManagedMcpCatalog('thread-fixture',expectation,async()=>read([environment]),'before-turn')).rejects.toMatchObject({
      code:'REJECTED',
      message:'Codex 受管专用工具目录不可核：原专用本机服务器来源、能力或认证不符（before-turn, environmentId=present）',
    });
  });
  it('rejects a later extra server, repeated pagination cursor or incomplete pagination',async()=>{
    const extra=vi.fn().mockResolvedValueOnce(read([server()],'next')).mockResolvedValueOnce(read([server({name:'other'})]));
    await expect(observeCodexManagedMcpCatalog('thread-fixture',expectation,extra)).rejects.toThrow('其他或重复');
    const repeated=vi.fn().mockResolvedValueOnce(read([server()],'next')).mockResolvedValue(read([],'next'));
    await expect(observeCodexManagedMcpCatalog('thread-fixture',expectation,repeated)).rejects.toThrow('分页未完整');
    let n=0;await expect(observeCodexManagedMcpCatalog('thread-fixture',expectation,async()=>read(n++===0?[server()]:[],'next-'+n))).rejects.toThrow('分页未完整');expect(n).toBe(8);
  });
  it('waiting is not actual readiness, even if a cached exact tool map exists',async()=>{
    expect(await observeCodexManagedMcpCatalog('thread-fixture',expectation,async()=>read([server({runtimeStatus:'starting'})]))).toEqual({state:'waiting'});
  });
});

it('reserves host validation time around the 180s independent software observer',()=>{
  const config=codexHostOnlyBridgeConfig('wy_fixture_bridge','/fixture',[]);
  expect(config).toContain('startup_timeout_sec=30,tool_timeout_sec=270}');
});
