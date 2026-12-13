import {createHash} from 'node:crypto';
import {closeSync,constants,fstatSync,lstatSync,openSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,join,normalize,parse} from 'node:path';
import {stringify} from 'smol-toml';
import {z} from 'zod';
import {codexFileCredentials,scopedCodexLogin} from '../ai/scoped-codex-login';
import {canonicalJson} from '../applications/manifest';
import {codexHostOnlyBridgeEnvironment,codexManagedMcpCatalogVersion,type CodexManagedMcpExpectation} from './codex-managed-mcp-catalog';
import {DriverError,type DriverOpenOptions} from './driver';

const access=z.enum(['read','write','deny']);
const policySchema=z.object({
  profile:z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),
  configSha256:z.string().regex(/^[a-f0-9]{64}$/),
  filesystem:z.record(z.string(),access),
}).strict();
export const codexWriterFilesystemDefaults=Object.freeze({':root':'deny',':minimal':'read',':tmpdir':'deny',':slash_tmp':'deny'} as const);
// Keep the local stdio Work bridge available without selecting a local
// execution environment when a turn does not explicitly name a worker.
export const codexWriterEnvironmentsToml='include_local = true\ndefault = "none"\n';
export function exactCodexWriterPath(path:string){
  return isAbsolute(path)&&normalize(path)===path&&path!==parse(path).root&&!/[\u0000-\u001F*?\[\]{}]/.test(path);
}
const fail=(reason:string):never=>{throw new DriverError('REJECTED','Codex 作者受限写入核验失败：'+reason);};
const equal=(a:unknown,b:unknown)=>canonicalJson(a)===canonicalJson(b);

type WriterFilesystem=z.infer<typeof policySchema>['filesystem'];
const sortedGrants=(filesystem:WriterFilesystem)=>Object.entries(filesystem).sort(([a],[b])=>a<b?-1:a>b?1:0);
export function codexWriterConfigurationToml(profile:string,filesystem:WriterFilesystem){
  return stringify({default_permissions:profile,permissions:{[profile]:{filesystem:Object.fromEntries(sortedGrants(filesystem)),network:{enabled:false}}}});
}

/** Project the same approved policy without changing the private login config. */
export function codexWriterSubscriptionArgs(policy:unknown,configToml?:string){
  const parsed=policySchema.safeParse(policy);
  if(!parsed.success)return fail('独立订阅作者权限配置无效');
  const {profile,filesystem,configSha256}=parsed.data;
  const toml=codexWriterConfigurationToml(profile,filesystem);
  if((configToml!==undefined&&configToml!==toml)||createHash('sha256').update(toml).digest('hex')!==configSha256)
    return fail('独立订阅作者权限配置摘要不符');
  const quote=(key:string)=>JSON.stringify(key).replace(/\u007f/g,'\\u007f');
  const grants=sortedGrants(filesystem).map(([key,value])=>`${quote(key)}=${quote(value)}`).join(',');
  return ['-c',`default_permissions=${quote(profile)}`,'-c',`permissions={${quote(profile)}={filesystem={${grants}},network={enabled=false}}}`];
}

function verifyCodexWriterSubscription(o:DriverOpenOptions,policy:z.infer<typeof policySchema>){
  const login=o.env.HOME&&scopedCodexLogin(o.env.HOME,o.env);
  if(!login||login.stateRoot!==o.env.CODEX_HOME)return fail('独立订阅作者登录状态根不可核');
  const expected=codexWriterSubscriptionArgs(policy).filter((_,index)=>index%2===1);
  const args=o.extraArgs??[];
  const settings=args.filter((_,index)=>args[index-1]==='-c');
  const overrides=settings.filter(value=>/^\s*["']?(?:default_permissions|permissions|cli_auth_credentials_store)["']?\s*(?:[.=]|$)/.test(value));
  if(!equal(overrides,[codexFileCredentials,...expected]))return fail('独立订阅作者启动参数与受准配置不符');
  return login.assertCurrent;
}
export function approvedCodexWriterBridgeEnvironment(env:Readonly<Record<string,string>>|undefined){
  return !env||!Object.keys(env).length||equal(env,codexHostOnlyBridgeEnvironment);
}

export type CodexManagedWriterOptions=ReturnType<typeof codexManagedWriterPolicy>;

export function verifyCodexWriterConfiguration(home:string,configSha256:string){
  const uid=process.getuid?.();
  const files=[{path:join(home,'config.toml'),expected:configSha256},
    {path:join(home,'environments.toml'),expected:createHash('sha256').update(codexWriterEnvironmentsToml).digest('hex')}];
  let homeIdentity:string|undefined;
  const fileIdentities=new Map<string,string>();
  const assertFile=(file:string,expected:string)=>{
    let fd:number|undefined;
    try{
      fd=openSync(file,constants.O_RDONLY|(constants.O_NOFOLLOW??0));
      const before=fstatSync(fd,{bigint:true}),current=lstatSync(file,{bigint:true});
      const identity=(value:typeof before)=>[value.dev,value.ino,value.size,value.mtimeNs,value.ctimeNs].join(':');
      if(!before.isFile()||before.nlink!==1n||before.mode&0o077n||uid!==undefined&&before.uid!==BigInt(uid)||before.size>1024n*1024n||identity(before)!==identity(current))
        return fail('原受准配置文件身份或访问权限不符');
      const currentIdentity=identity(before);
      const fileIdentity=fileIdentities.get(file);
      if(fileIdentity&&fileIdentity!==currentIdentity)return fail('原受准配置文件已变化');
      const bytes=readFileSync(fd);
      if(identity(fstatSync(fd,{bigint:true}))!==currentIdentity||identity(lstatSync(file,{bigint:true}))!==currentIdentity||
        createHash('sha256').update(bytes).digest('hex')!==expected)return fail('原受准配置文件摘要不符');
      fileIdentities.set(file,currentIdentity);
    }catch(error){
      if(error instanceof DriverError)throw error;
      fail('原受准配置文件不可读取');
    }finally{if(fd!==undefined)closeSync(fd);}
  };
  const assertConfigFile=()=>{
    try{
      const dir=lstatSync(home,{bigint:true});
      if(!dir.isDirectory()||realpathSync(home)!==home||dir.mode&0o077n||uid!==undefined&&dir.uid!==BigInt(uid))return fail('私有配置根已变化');
      const dirId=[dir.dev,dir.ino].join(':');
      if(homeIdentity&&homeIdentity!==dirId)return fail('私有配置根身份已变化');
      for(const file of files)assertFile(file.path,file.expected);
      homeIdentity=dirId;
    }catch(error){
      if(error instanceof DriverError)throw error;
      fail('私有配置根不可读取');
    }
  };
  assertConfigFile();
  return assertConfigFile;
}

/** The driver confirms the frozen launch configuration, actual merged settings
 * and native thread response against the host-approved policy. */
export function codexManagedWriterPolicy(o:DriverOpenOptions){
  const parsed=policySchema.safeParse(o.nativeGitAuthor?.codex);
  const home=o.env.CODEX_HOME;
  if(!o.nativeGitAuthor||!parsed.success||!home||!isAbsolute(home)||!o.managedContext||
    o.readOnly||o.textOnly||o.tier!=='ask'||o.executable.version!==codexManagedMcpCatalogVersion||
    o.codexCliPermissions!==parsed.data.profile||o.env.CODEX_EXEC_SERVER_URL||!o.model||!o.managedMcpTools||o.recoverGoals||o.resumedGoal)
    return fail('没有经宿主核准的具体写入配置');
  const {profile,configSha256,filesystem}=parsed.data;
  for(const [key,value] of Object.entries(codexWriterFilesystemDefaults)){
    if(filesystem[key]!==value)return fail('默认根和临时目录的权限未封闭');
  }
  const writableRoots:string[]=[];
  for(const [key,value] of Object.entries(filesystem)){
    if(Object.hasOwn(codexWriterFilesystemDefaults,key))continue;
    if(!exactCodexWriterPath(key))
      return fail('存在非精确的物理权限路径');
    if(value==='write')writableRoots.push(key);
  }
  if(!writableRoots.length)return fail('缺少核准的实际写入路径');
  const assertConfigFile=o.codexSubscriptionBinding
    ?verifyCodexWriterSubscription(o,parsed.data):verifyCodexWriterConfiguration(home,configSha256);
  return {profile,filesystem,cwd:o.cwd,writableRoots:writableRoots.sort(),assertConfigFile,choice:{model:o.model,effort:o.managedEffort??null}};
}

const threadPolicy=z.object({
  cwd:z.string(),approvalPolicy:z.literal('never'),approvalsReviewer:z.literal('user'),
  activePermissionProfile:z.object({id:z.string(),extends:z.null()}),
  sandbox:z.object({type:z.literal('workspaceWrite'),networkAccess:z.literal(false),writableRoots:z.array(z.string()),
    excludeTmpdirEnvVar:z.literal(true),excludeSlashTmp:z.literal(true)}),
});
export function assertCodexWriterThread(value:unknown,policy:CodexManagedWriterOptions){
  const result=threadPolicy.safeParse(value);
  if(!result.success||result.data.cwd!==policy.cwd||result.data.activePermissionProfile.id!==policy.profile||
    !equal([...result.data.sandbox.writableRoots].sort(),policy.writableRoots))
    fail('真实原生回复的权限、审批、工作目录或写入路径不符');
}

const record=z.record(z.string(),z.unknown());
const profileSchema=z.object({
  extends:z.null(),workspace_roots:z.null(),credentials:z.null(),filesystem:record,network:record,
});
const mergedConfig=z.object({config:z.object({
  default_permissions:z.string(),permissions:z.record(z.string(),profileSchema),
  sandbox_mode:z.null(),sandbox_workspace_write:z.null(),allow_login_shell:z.literal(false),web_search:z.literal('disabled'),
  features:z.object({apps:z.literal(false),plugins:z.literal(false),remote_plugin:z.literal(false),hooks:z.literal(false),shell_snapshot:z.literal(false)}),
  mcp_servers:z.record(z.string(),z.object({command:z.string(),args:z.array(z.string()),environment_id:z.literal('local'),
    enabled:z.literal(true),required:z.literal(true),env:z.record(z.string(),z.string()).optional(),
    startup_timeout_sec:z.literal(30).optional(),default_tools_approval_mode:z.literal('approve').optional(),
    tool_timeout_sec:z.number().positive().nullable().optional(),url:z.null().optional()}).strict()),
})});
export function assertCodexWriterMergedConfig(value:unknown,policy:CodexManagedWriterOptions,expectation:CodexManagedMcpExpectation,
    server:NonNullable<DriverOpenOptions['mcpServers']>[string]){
  const actual=mergedConfig.safeParse(value);
  if(!actual.success)return fail('原生合并配置缺少可核字段');
  const {config}=actual.data,p=config.permissions[policy.profile],m=config.mcp_servers[expectation.serverName];
  if(!approvedCodexWriterBridgeEnvironment(server.env)||config.default_permissions!==policy.profile||Object.keys(config.permissions).length!==1||!p||
    Object.keys(config.mcp_servers).length!==1||!m||m.command!==server.command||!equal(m.args,server.args)||!equal(m.env??{},server.env??{}))
    return fail('实际合并具名配置或专用桥已变化');
  const {glob_scan_max_depth,...filesystem}=p.filesystem;
  if(glob_scan_max_depth!==null||!equal(filesystem,policy.filesystem)||
    p.network.enabled!==false||Object.entries(p.network).some(([name,v])=>name!=='enabled'&&v!==null))
    fail('实际合并文件读写或网络权限已变化');
}
