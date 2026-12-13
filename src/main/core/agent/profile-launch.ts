// 配置档案到程序化驱动参数的适配（技术方案 T1.5 §7.2）。复用现有 planAgentLaunch 的来源、凭据与模型裁定，
// 只把面向终端的命令行参数改写成驱动参数：权限参数一律丢弃（档位每轮由驱动显式下发）。
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { parse as parseToml } from 'smol-toml';
import type { CodeAgentTool, ProviderView, RunConfigView } from '@shared/ai-agents';
import { managedClaudeRoot, managedCodexRoot, planAgentLaunch, type AgentLaunchPlan } from '../ai/agent-launch-plan';
import { codexFileCredentials, scopedCodexLogin } from '../ai/scoped-codex-login';
import { RUNTIME_ISOLATION } from '../capabilities/capability-service';
import type { DriverId } from './capabilities';
import { antigravityArgs } from './drivers/antigravity-acp';
import { codexConfigurationArgs, discoverCapabilities, projectLayers } from '../capabilities/discovery';
import { skillAdapter } from '../capabilities/skill-adapters';
import { codexHostOnlyAppsDisabledConfig } from './codex-managed-mcp-catalog';
import { codexWriterSubscriptionArgs } from './codex-managed-writer-policy';
import type {ManagedNativeGitLaunchPolicy} from './managed-work-boundary';

export interface ProfileLaunch {
  driverId: DriverId;
  /** 执行器命令或用户显式路径，交发现服务解析 realpath 与版本。 */
  command: string;
  env: Record<string, string>;
  stateRoot: string;
  /** 影响原生会话兼容性的冻结输入：来源、供应商、托管配置根、扩展开关。 */
  compatibility: Record<string, unknown>;
  model?: string;
  extraArgs: string[];
  codexSubscriptionProfileArgs?: readonly string[];
  settingSources?: ('user' | 'project' | 'local')[];
  nativeProjectSkillRoots?: string[];
  plan: AgentLaunchPlan;
}

export interface ProfileLaunchInput {
  config: RunConfigView;
  tool: CodeAgentTool;
  provider?: ProviderView;
  key?: string;
  cwd: string;
  userData: string;
  runId: string;
  baseEnv: Record<string, string>;
  model?: string;
  /** 订阅登录才有的“沿用我的扩展”开关；托管供应商始终隔离。 */
  carryExtensions?: boolean;
  /** A real task without WillYou project ownership, even when cwd is a registered project directory. */
  standalone?: boolean;
  /** Explicit host-owned Work/Group execution, not a provider profile's
   * ordinary M14 run. Never inherits unrelated shell credentials. */
  governed?: boolean;
  scopedCodexFileLogin?: boolean;
  codexAuthor?:ManagedNativeGitLaunchPolicy;
}

/** Codex 全局参数里只保留 -c 与 --disable 两类（成对）；-m 改为模型参数，沙箱与审批参数丢弃。 */
export function codexArgsToDriver(args: readonly string[]): { extraArgs: string[]; model?: string } {
  const extraArgs: string[] = []; let model: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const flag = args[i], value = args[i + 1];
    if (flag === '-c' || flag === '--config' || flag === '--disable' || flag === '--enable') {
      if (value === undefined || value.startsWith('-')) throw new Error(`参数 ${flag} 缺少取值`);
      extraArgs.push(flag === '--config' ? '-c' : flag, value); i++; continue;
    }
    if (flag === '-m' || flag === '--model') { if (!value) throw new Error('模型参数缺少取值'); model = value; i++; continue; }
    if (flag === '-s' || flag === '--sandbox' || flag === '-a' || flag === '--ask-for-approval') { i++; continue; }
    if (flag === '--no-alt-screen' || flag === '--search' || flag === '--no-daemon' || flag.startsWith('--dangerously')) continue;
    throw new Error(`无法用于程序化运行的 Codex 参数：${flag}`);
  }
  return { extraArgs, ...(model ? { model } : {}) };
}

function isolatedEnv(base: Record<string, string>, prefixes: readonly string[], names: readonly string[], extra: Record<string, string>) {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(base)) if (!prefixes.some(p => k.startsWith(p)) && !names.includes(k)) env[k] = v;
  return { ...env, ...extra };
}

const safeWorkBaseNames=new Set(['PATH','HOME','USERPROFILE','LANG','LC_ALL','LC_CTYPE','TZ','TERM','COLORTERM','SYSTEMROOT','WINDIR','ComSpec','PATHEXT','SSL_CERT_FILE','SSL_CERT_DIR','NODE_EXTRA_CA_CERTS',
  'HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','NO_PROXY','http_proxy','https_proxy','all_proxy','no_proxy']);
function governedBase(i:ProfileLaunchInput){
  const allowed=new Set(safeWorkBaseNames);
  // Native login roots identify the explicitly selected login profile. API
  // providers get entirely different host-owned state roots below.
  if(i.config.source==='login')allowed.add(i.config.kind==='codex'?'CODEX_HOME':'CLAUDE_CONFIG_DIR');
  return Object.fromEntries(Object.entries(i.baseEnv).filter(([name])=>allowed.has(name)));
}
export function restrictWorkGit(env:Record<string,string>){
  env.GIT_CONFIG_GLOBAL=process.platform==='win32'?'NUL':'/dev/null';
  env.GIT_CONFIG_NOSYSTEM='1';env.GIT_TERMINAL_PROMPT='0';
  delete env.GIT_SSH_COMMAND;delete env.SSH_AUTH_SOCK;
}
function privateProviderRuntime(plan:AgentLaunchPlan,env:Record<string,string>,root:string){
  const home=join(root,'home'),temp=join(root,'tmp'),config=join(root,'xdg-config'),data=join(root,'xdg-data'),cache=join(root,'xdg-cache');
  Object.assign(env,{HOME:home,USERPROFILE:home,TMPDIR:temp,TMP:temp,TEMP:temp,XDG_CONFIG_HOME:config,XDG_DATA_HOME:data,XDG_CACHE_HOME:cache});
  plan.governedDirectories=[home,temp,config,data,cache];
  restrictWorkGit(env);
}

const physical=(path:string)=>{try{return realpathSync(path);}catch{return resolve(path);}};
/** CLI-only trust/Skill overrides: never change a user's or a shared managed
 * profile's persisted trust. Native Codex can load project config and project
 * Skills from cwd even when WillYou's project_id is null. */
function isolateCodexProject(cwd:string,home:string,stateRoot:string,extraArgs:string[]):string[]{
  const paths=new Set<string>();
  for(const start of [resolve(cwd),physical(cwd)])for(let path=start;;path=dirname(path)){
    paths.add(path);if(dirname(path)===path)break;
  }
  extraArgs.push('-c','projects={'+[...paths].map(path=>JSON.stringify(path)+'={trust_level="untrusted"}').join(',')+'}');
  const adapter=skillAdapter('codex')!;
  const candidates=[{cwd:resolve(cwd),home:resolve(home)},{cwd:physical(cwd),home:physical(home)}];
  const roots=[...new Set(candidates.flatMap(c=>projectLayers(c.cwd,c.home).flatMap(adapter.projectRoots)))].filter(existsSync);
  const skills=[...new Set(candidates.flatMap(c=>discoverCapabilities({...c,runner:'codex',stateRoot,path:'',projectSkillsOnly:true})
    .filter(row=>row.kind==='skill'&&!!row.projectRoot&&basename(row.path)==='SKILL.md').map(row=>row.path)))];
  if(skills.length){
    // The native CLI keeps lower file-layer path flags, but the last CLI array
    // replaces an earlier CLI array. Preserve that original explicit selection.
    let invalid=false;const {overrides}=codexConfigurationArgs(extraArgs,()=>{invalid=true;});
    let flags:Record<string,unknown>[]=[];
    for(const override of overrides){
      const configured=(override.skills as {config?:unknown}|undefined)?.config;if(configured===undefined)continue;
      if(!Array.isArray(configured)||configured.some(row=>!row||typeof row!=='object'||typeof row.path!=='string'||typeof row.enabled!=='boolean')){invalid=true;continue;}
      flags=configured as Record<string,unknown>[];
    }
    if(invalid)throw new Error('无法核对通用任务的原 Codex Skill 启用配置');
    const disabled=new Set(skills.map(path=>resolve(path)));
    flags=flags.filter(row=>!disabled.has(resolve(cwd,row.path as string)));
    flags.push(...skills.map(path=>({path,enabled:false})));
    const inline=(value:unknown):string=>{
      if(typeof value==='string')return JSON.stringify(value);
      if(typeof value==='boolean'||typeof value==='bigint'||typeof value==='number'&&Number.isFinite(value))return String(value);
      if(Array.isArray(value))return '['+value.map(inline).join(',')+']';
      if(value&&typeof value==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(value)))return '{'+Object.entries(value).map(([k,v])=>JSON.stringify(k)+'='+inline(v)).join(',')+'}';
      throw new Error('无法按原配置可靠保留通用任务的 Codex Skill 启用规则');
    };
    extraArgs.push('-c','skills.config='+inline(flags));
  }
  return roots;
}

export function resolveProfileLaunch(i: ProfileLaunchInput): ProfileLaunch {
  const plan = planAgentLaunch({ config: i.config, tool: i.tool, provider: i.provider, key: i.key, permission: 'ask', cwd: i.cwd, userData: i.userData, runId: i.runId, ...(i.model ? { model: i.model } : {}) });
  const p = plan.profile;
  const governed=i.governed===true;
  const subscription=i.config.source==='login'&&i.tool.login==='subscription';
  if(i.codexAuthor&&(!governed||p.runner!=='codex'||i.config.source!=='provider'&&
    !(subscription&&i.scopedCodexFileLogin&&i.baseEnv.HOME&&i.baseEnv.CODEX_HOME&&scopedCodexLogin(i.baseEnv.HOME,i.baseEnv))))
    throw new Error('独立 Git 作者需要已核供应商配置或独立订阅，本机登录状态根不可核');
  if(governed&&p.runner==='claude'){
    // The governed contract leaves the context window, trigger and summary
    // entirely to the native runtime. Ordinary provider policy stays intact.
    delete p.env.CLAUDE_CODE_DISABLE_1M_CONTEXT;
    delete p.env.CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD;
    Object.assign(p.env,{CLAUDE_AGENT_SDK_DISABLE_BUILTIN_AGENTS:'1',CLAUDE_CODE_ENABLE_TELEMETRY:'0',
      DISABLE_AUTOUPDATER:'1',DISABLE_TELEMETRY:'1',ENABLE_TOOL_SEARCH:'false'});
  }
  const env = isolatedEnv(governed?governedBase(i):i.baseEnv, [...(p.isolatePrefixes ?? []), ...RUNTIME_ISOLATION], p.isolateNames ?? [], p.env);
  const managed = i.config.source === 'provider';
  const carry = managed||governed||i.scopedCodexFileLogin ? false : i.carryExtensions !== false;
  if(governed)restrictWorkGit(env);
  const scopeCompatibility=governed?{governedWorkIsolation:1}:{};
  // 只保存凭据与端点来源的摘要；换账号／凭据或端点不能恢复旧账号的原生绑定。
  const identity = createHash('sha256').update(JSON.stringify({ key: i.key ?? null, env: Object.fromEntries(Object.entries(p.env).filter(([k]) => /KEY|TOKEN|BASE_URL|ACCOUNT/.test(k))) })).digest('hex');
  if (p.runner === 'antigravity') {
    const stateRoot = join(i.userData, 'agents', 'antigravity', createHash('sha256').update(JSON.stringify([i.config.id, identity,...(governed?['managed-work-v1']:[])])).digest('hex').slice(0, 32));
    plan.antigravityRoot = stateRoot;
    Object.assign(env, {
      HOME: stateRoot, USERPROFILE: stateRoot, XDG_CONFIG_HOME: join(stateRoot, 'config'),
      XDG_DATA_HOME: join(stateRoot, 'data'), XDG_CACHE_HOME: join(stateRoot, 'cache'),
    });
    if(governed)privateProviderRuntime(plan,env,stateRoot);
    return {
      driverId: 'antigravity-acp', command: i.tool.customPath || i.tool.executable, env, stateRoot,
      compatibility: { source: i.config.source, providerId: i.config.providerId, identity, extensions: false,...scopeCompatibility },
      model: plan.model ?? undefined, extraArgs: antigravityArgs(join(stateRoot, '.gemini')), plan,
    };
  }
  if (p.runner === 'claude') {
    let stateRoot = plan.claudeRoot ?? env.CLAUDE_CONFIG_DIR ?? join(env.HOME ?? homedir(), '.claude');
    if(governed&&managed){
      const ordinary=stateRoot;
      stateRoot=managedClaudeRoot(i.userData,i.config.id+'#managed-work-v1');
      plan.claudeRoot=stateRoot;env.CLAUDE_CONFIG_DIR=stateRoot;p.env.CLAUDE_CONFIG_DIR=stateRoot;
      plan.files=plan.files.map(file=>{
        if(dirname(file.path)!==ordinary||basename(file.path)!=='settings.json')throw Error('受管 Claude 配置文件身份不可核');
        return {...file,path:join(stateRoot,basename(file.path))};
      });
      privateProviderRuntime(plan,env,stateRoot);
    }
    return {
      driverId: 'claude-sdk', command: i.tool.customPath || i.tool.executable, env, stateRoot,
      compatibility: { source: i.config.source, providerId: i.config.providerId, identity, extensions: carry,...scopeCompatibility },
      ...(plan.model ? { model: plan.model } : {}),
      extraArgs: [],
      // 托管根本身就是隔离的 user 配置；订阅登录关闭扩展时去掉 user（技术方案 §7.2）。
      settingSources: governed?[]:i.standalone ? managed||carry ? ['user'] : [] : managed ? ['user'] : carry ? ['user', 'project', 'local'] : ['project', 'local'],
      plan,
    };
  }
  if (p.runner === 'codex') {
    const { extraArgs, model } = codexArgsToDriver(p.args);
    const author=i.codexAuthor?.permit;
    const managedScope=author
      ?JSON.stringify(['git-author',i.config.id,i.provider?.identityRevision,identity,author.receiptDigest,author.commandDigest,author.codex.configSha256])
      :i.config.id+(governed?'#managed-work-v1':'');
    const stateRoot = managed ? managedCodexRoot(author?realpathSync(i.userData):i.userData,managedScope) : env.CODEX_HOME ?? join(env.HOME ?? homedir(), '.codex');
    if (managed) {
      env.CODEX_HOME = stateRoot; p.env.CODEX_HOME = stateRoot; plan.codexRoot = stateRoot;
      // D06-72: Codex also discovers Skills from shared folders under HOME, so a managed run gets a private HOME.
      // The user's Git and SSH configuration still apply (user decision 2026-11-19); OpenSSH reads keys from the account home anyway.
      if(governed)privateProviderRuntime(plan,env,stateRoot);
      else{
        const userHome = env.HOME ?? homedir();
        env.HOME = join(stateRoot, 'home');
        if (!env.GIT_CONFIG_GLOBAL) {
          const gitConfig = [join(userHome, '.gitconfig'), join(env.XDG_CONFIG_HOME ?? join(userHome, '.config'), 'git', 'config')].find(f => existsSync(f));
          if (gitConfig) env.GIT_CONFIG_GLOBAL = gitConfig;
        }
        const sshConfig = join(userHome, '.ssh', 'config');
        if (!env.GIT_SSH_COMMAND && existsSync(sshConfig)) env.GIT_SSH_COMMAND = `ssh -F ${JSON.stringify(sshConfig)}`;
      }
    }
    if (!carry && !managed) {
      const file = join(stateRoot, 'config.toml');
      if (existsSync(file)) {
        if (statSync(file).size > 1024 * 1024) throw new Error('Codex 用户配置过大，无法核对扩展；请保持沿用或检查配置');
        const config = parseToml(readFileSync(file, 'utf8'));
        const servers = config.mcp_servers;
        if (servers && typeof servers === 'object' && !Array.isArray(servers)) {
          const names = Object.keys(servers);
          if (names.length) extraArgs.push('-c', `mcp_servers={${names.map(name => `${JSON.stringify(name)}={enabled=false}`).join(',')}}`);
        }
      }
    }
    if(i.scopedCodexFileLogin){
      for(const name of ['CFFIXED_USER_HOME','XDG_CONFIG_HOME','XDG_DATA_HOME','XDG_STATE_HOME','XDG_CACHE_HOME'])
        if(i.baseEnv[name]!==undefined)env[name]=i.baseEnv[name];
      extraArgs.push('-c',codexFileCredentials);
    }
    const codexSubscriptionProfileArgs=governed&&i.config.source==='login'&&i.tool.login==='subscription'
      ?Object.freeze([...extraArgs,'-c',codexHostOnlyAppsDisabledConfig]):undefined;
    // The isolated login config must stay unchanged when Codex opens a new project.
    const nativeProjectSkillRoots=i.standalone||governed||i.scopedCodexFileLogin
      ?isolateCodexProject(i.cwd,env.HOME??homedir(),stateRoot,extraArgs):undefined;
    if(i.codexAuthor&&subscription)extraArgs.push(...codexWriterSubscriptionArgs(i.codexAuthor.permit.codex,i.codexAuthor.configToml));
    // Freeze the separate account connector surface as well as configured
    // MCP/Skills. This is a launch-only setting, never a user config mutation.
    if(governed)extraArgs.push('-c',codexHostOnlyAppsDisabledConfig);
    return {
      driverId: 'codex-app-server', command: i.tool.customPath || i.tool.executable, env, stateRoot,
      compatibility: { source: i.config.source, providerId: i.config.providerId, identity, extensions: carry,...scopeCompatibility,
        ...(author?{gitAuthorConfiguration:author.codex.configSha256}:{}) },
      ...(model ?? plan.model ? { model: model ?? plan.model! } : {}),
      extraArgs, plan,...(nativeProjectSkillRoots?{nativeProjectSkillRoots}:{}),
      ...(codexSubscriptionProfileArgs?{codexSubscriptionProfileArgs}:{}),
    };
  }
  throw new Error(`暂不支持的执行器：${p.runner}`);
}
