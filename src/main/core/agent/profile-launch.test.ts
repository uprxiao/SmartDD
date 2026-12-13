import { afterEach, expect, it } from 'vitest';
import { chmodSync, existsSync, lstatSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import {createHash} from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { CodeAgentTool, RunConfigView } from '@shared/ai-agents';
import { materializeAgentPlan } from '../ai/agent-launch-files';
import { resolveProfileLaunch } from './profile-launch';
import { subscriptionCatalogScope } from './subscription-catalog';
import { bindCodexSubscriptionTarget, codexSubscriptionTargetSubject } from './codex-subscription-binding';
import { assertManagedLaunchUnchanged, observeManagedNativeLaunch } from './managed-launch';
import { parse as parseToml, stringify } from 'smol-toml';
import {materializeCodexWriterConfiguration} from './codex-writer-launch-files';
import {codexWriterEnvironmentsToml} from './codex-managed-writer-policy';
const roots: string[] = [];
afterEach(() => roots.splice(0).forEach(p => rmSync(p, { recursive: true, force: true })));
const tool: CodeAgentTool = { id: 't', kind: 'codex', executable: 'codex', installed: true, login: 'subscription', version: '0.169.0' };
const config: RunConfigView = { id: 'c', name: 'Login', toolId: 't', kind: 'codex', source: 'login', providerId: null, models: [], defaultModel: null, homeVisible: true, isDefault: true, loggedOut: false, nameCustomized: true, order: 0, available: true, legacyReason: null };
function fixture() { const home = realpathSync(mkdtempSync(join(tmpdir(), 'm14-profile-'))); roots.push(home); const state = join(home, '.codex'); mkdirSync(state); return { home, state, input: { config, tool, cwd: home, userData: join(home, 'data'), runId: '11111111-1111-4111-a111-111111111111', baseEnv: { HOME: home, CODEX_HOME: state } } }; }

it('keeps a governed subscription profile tied to its account and profile settings across exact task projections', () => {
  const f=fixture(),probe=join(f.home,'private-probe'),work=join(f.home,'private-work'),binary=join(f.home,'fixture-executable');
  const globalConfig=join(f.state,'config.toml'),auth=join(f.state,'auth.json'),localConfig=join(work,'.codex','config.toml');
  mkdirSync(probe);mkdirSync(join(work,'.codex'),{recursive:true});
  writeFileSync(binary,'fixture executable');writeFileSync(auth,'fixture account state');
  writeFileSync(globalConfig,'[mcp_servers.user]\ncommand="first"\n');
  writeFileSync(localConfig,'[mcp_servers.project]\ncommand="local"\n');
  const actualTool={...tool,version:'0.173.0',executable:binary},executable={path:binary,version:actualTool.version};
  const model='fixture-sol',effort='high',catalog={accountFingerprint:'a'.repeat(64),models:[{id:model,name:model,efforts:[effort],defaultEffort:effort}]};
  const source=(cwd:string,account=catalog,legacy=false)=>{
    const launch=resolveProfileLaunch({...f.input,tool:actualTool,cwd,model,governed:true});
    const scopeDigest=subscriptionCatalogScope(config.id,launch,actualTool,cwd).key;
    const profileScopeDigest=legacy?undefined:subscriptionCatalogScope(config.id,launch,actualTool,cwd,'profile').key;
    const binding=bindCodexSubscriptionTarget({profileId:config.id,scopeDigest,profileScopeDigest,executable,model,effort,catalog:account});
    const {profileScopeDigest:_profileScopeDigest,...continuation}=binding;
    return {...launch,executable,cwd,profileId:config.id,tier:'ask' as const,readOnly:true,model,managedEffort:effort,
      compatibility:{...launch.compatibility,codexSubscriptionBinding:continuation},codexSubscriptionBinding:binding};
  };
  const original=source(probe),project=source(work);
  const originalObservation=observeManagedNativeLaunch(original),projectObservation=observeManagedNativeLaunch(project);
  expect(project.extraArgs).not.toEqual(original.extraArgs);
  expect(project.codexSubscriptionBinding.scopeDigest).not.toBe(original.codexSubscriptionBinding.scopeDigest);
  expect(projectObservation.configurationDigest).not.toBe(originalObservation.configurationDigest);
  expect(projectObservation.profileRuntimeFingerprint).toBe(originalObservation.profileRuntimeFingerprint);
  expect(codexSubscriptionTargetSubject(project.codexSubscriptionBinding)).toBe(codexSubscriptionTargetSubject(original.codexSubscriptionBinding));
  expect(()=>assertManagedLaunchUnchanged(project,originalObservation)).toThrow();
  expect(()=>assertManagedLaunchUnchanged(project,projectObservation)).not.toThrow();
  expect(project.compatibility).toEqual(source(work,catalog,true).compatibility);
  expect(observeManagedNativeLaunch(source(probe,catalog,true)).profileRuntimeFingerprint)
    .not.toBe(observeManagedNativeLaunch(source(work,catalog,true)).profileRuntimeFingerprint);
  expect(observeManagedNativeLaunch(source(work,{...catalog,accountFingerprint:'b'.repeat(64)})).profileRuntimeFingerprint)
    .not.toBe(projectObservation.profileRuntimeFingerprint);
  expect(()=>observeManagedNativeLaunch({...project,codexSubscriptionBinding:original.codexSubscriptionBinding})).toThrow();

  writeFileSync(localConfig,'[mcp_servers.another_project]\ncommand="changed"\n');
  const editedProject=observeManagedNativeLaunch(source(work));
  expect(editedProject.configurationDigest).not.toBe(projectObservation.configurationDigest);
  expect(editedProject.profileRuntimeFingerprint).toBe(projectObservation.profileRuntimeFingerprint);

  writeFileSync(globalConfig,'[mcp_servers.other_user]\ncommand="different"\n');
  const editedProfile=source(work);
  expect(observeManagedNativeLaunch(editedProfile).profileRuntimeFingerprint).not.toBe(projectObservation.profileRuntimeFingerprint);
  expect(codexSubscriptionTargetSubject(editedProfile.codexSubscriptionBinding)).not.toBe(codexSubscriptionTargetSubject(project.codexSubscriptionBinding));
  writeFileSync(auth,'different original account state');
  expect(observeManagedNativeLaunch(source(work)).profileRuntimeFingerprint)
    .not.toBe(observeManagedNativeLaunch(editedProfile).profileRuntimeFingerprint);
});
it('A07: disables each personal MCP at launch without writing user config, including quoted names; carry restores normal loading', () => {
  const f = fixture(), file = join(f.state, 'config.toml');
  const original = '[mcp_servers.normal]\ncommand="first"\n[mcp_servers."with.dot"]\ncommand="second"\n'; writeFileSync(file, original);
  const isolated = resolveProfileLaunch({ ...f.input, carryExtensions: false });
  expect(isolated.extraArgs).toContain('mcp_servers={"normal"={enabled=false},"with.dot"={enabled=false}}');
  expect(resolveProfileLaunch(f.input).extraArgs.some(a => a.includes('enabled=false'))).toBe(false);
  expect(readFileSync(file, 'utf8')).toBe(original);
  expect(isolated.compatibility.extensions).toBe(false);
});
it('A07: malformed personal configuration fails visibly instead of claiming extensions were isolated', () => {
  const f = fixture(); writeFileSync(join(f.state, 'config.toml'), '[invalid');
  expect(() => resolveProfileLaunch({ ...f.input, carryExtensions: false })).toThrow();
});
it('A07: Claude login extension opt-out excludes user settings while retaining project rules', () => {
  const f = fixture();
  const result = resolveProfileLaunch({ ...f.input, config: { ...config, kind: 'claude' }, tool: { ...tool, kind: 'claude', executable: 'claude' }, carryExtensions: false });
  expect(result.settingSources).toEqual(['project', 'local']);
  expect(result.compatibility.extensions).toBe(false);
});

it('M16 A43 standalone Codex excludes the trusted native project and all cwd ancestors on invocation only', () => {
  const f=fixture(),project=join(f.home,'registered-project'),child=join(project,'child');mkdirSync(child,{recursive:true});
  const skill=join(project,'.agents','skills','project-fixture','SKILL.md');mkdirSync(join(skill,'..'),{recursive:true});writeFileSync(skill,'---\nname: project-fixture\ndescription: Project fixture\n---\n');
  const file=join(f.state,'config.toml'),original=`[projects.${JSON.stringify(project)}]\ntrust_level="trusted"\n[mcp_servers.global_fixture]\ncommand="/usr/bin/true"\n`;writeFileSync(file,original);
  const ordinary=resolveProfileLaunch({...f.input,cwd:child});
  const standalone=resolveProfileLaunch({...f.input,cwd:child,standalone:true});
  expect(ordinary.extraArgs.some(a=>a.startsWith('projects='))).toBe(false);
  const override=standalone.extraArgs.filter(a=>a.startsWith('projects=')).at(-1);expect(override).toBeTruthy();
  const projects=(parseToml(override!) as unknown as {projects:Record<string,{trust_level:string}>}).projects;
  expect(projects[child]).toEqual({trust_level:'untrusted'});expect(projects[project]).toEqual({trust_level:'untrusted'});
  const skills=standalone.extraArgs.filter(a=>a.startsWith('skills.config=')).at(-1);expect(skills).toBeTruthy();
  expect((parseToml(skills!) as unknown as {skills:{config:{path:string;enabled:boolean}[]}}).skills.config).toContainEqual({path:skill,enabled:false});
  expect(ordinary.extraArgs.some(a=>a.startsWith('skills.config='))).toBe(false);
  expect(readFileSync(file,'utf8')).toBe(original);
  expect(standalone.stateRoot).toBe(ordinary.stateRoot);
});

it('preserves the isolated file-backed Codex login when opening an ordinary registered project', () => {
  const f = fixture();
  const project = join(f.home, 'first-project');
  const file = join(f.state, 'config.toml');
  const original = 'cli_auth_credentials_store = "file"\n';
  mkdirSync(project);
  writeFileSync(file, original);

  const scoped = resolveProfileLaunch({...f.input, cwd: project, scopedCodexFileLogin: true});
  const trust = scoped.extraArgs.find(arg => arg.startsWith('projects='));
  expect(trust).toBeDefined();
  const {projects} = parseToml(trust!) as unknown as {projects: Record<string, {trust_level: string}>};
  expect(projects[project]).toEqual({trust_level: 'untrusted'});
  expect(scoped.stateRoot).toBe(f.state);
  expect(scoped.compatibility.extensions).toBe(false);
  expect(readFileSync(file, 'utf8')).toBe(original);

  const ordinary = resolveProfileLaunch({...f.input, cwd: project});
  expect(ordinary.extraArgs.some(arg => arg.startsWith('projects='))).toBe(false);
});

it('M16 A43 standalone Claude excludes native project/local settings without altering ordinary project launch or personal extension choice',()=>{
  const f=fixture(),input={...f.input,config:{...config,kind:'claude' as const},tool:{...tool,kind:'claude' as const,executable:'claude'}};
  expect(resolveProfileLaunch(input).settingSources).toEqual(['user','project','local']);
  expect(resolveProfileLaunch({...input,standalone:true}).settingSources).toEqual(['user']);
  expect(resolveProfileLaunch({...input,standalone:true,carryExtensions:false}).settingSources).toEqual([]);
});

it('A07: managed Codex has a materialized private state root and does not inherit or modify the user root', () => {
  const f = fixture(); mkdirSync(f.input.userData); const userConfig=join(f.state,'config.toml');writeFileSync(userConfig,'[mcp_servers.personal]\ncommand="personal"\n');
  const provider={id:'p',name:'Fixture',preset:null,endpoints:{responses:'http://127.0.0.1:9/v1'},authType:'bearer' as const,hasKey:true,identityRevision:1,models:[{id:'a',name:'a',offline:false,contextWindow:null,availability:{claude:'untested' as const,codex:'untested' as const}}],recommended:{},refreshedAt:null};
  const result=resolveProfileLaunch({...f.input,config:{...config,source:'provider',providerId:'p',models:['a'],defaultModel:'a'},provider,key:'PUBLIC_FIXTURE_KEY'});
  expect(result.stateRoot).not.toBe(f.state);expect(result.env.CODEX_HOME).toBe(result.stateRoot);
  materializeAgentPlan(result.plan,f.input.userData,f.input.cwd);expect(existsSync(result.stateRoot)).toBe(true);
  expect(readFileSync(userConfig,'utf8')).toContain('personal');
});
it('A07 D06-72: managed Codex runs with a private HOME so shared personal Skill folders are not discovered, while Git and SSH configuration still apply', () => {
  const f = fixture(); mkdirSync(f.input.userData);
  writeFileSync(join(f.home, '.gitconfig'), '[user]\n\tname = Fixture\n');
  mkdirSync(join(f.home, '.ssh')); writeFileSync(join(f.home, '.ssh', 'config'), 'Host fixture\n');
  mkdirSync(join(f.home, '.agents', 'skills', 'personal'), { recursive: true });
  const provider={id:'p',name:'Fixture',preset:null,endpoints:{responses:'http://127.0.0.1:9/v1'},authType:'bearer' as const,hasKey:true,identityRevision:1,models:[{id:'a',name:'a',offline:false,contextWindow:null,availability:{claude:'untested' as const,codex:'untested' as const}}],recommended:{},refreshedAt:null};
  const managed=resolveProfileLaunch({...f.input,config:{...config,source:'provider',providerId:'p',models:['a'],defaultModel:'a'},provider,key:'PUBLIC_FIXTURE_KEY'});
  expect(managed.env.HOME).toBe(join(managed.stateRoot,'home'));
  expect(managed.env.HOME?.startsWith(f.input.userData)).toBe(true);
  materializeAgentPlan(managed.plan,f.input.userData,f.input.cwd);
  expect(existsSync(managed.env.HOME!)).toBe(true);
  expect(existsSync(join(managed.env.HOME!, '.agents'))).toBe(false);
  expect(managed.env.GIT_CONFIG_GLOBAL).toBe(join(f.home, '.gitconfig'));
  expect(managed.env.GIT_SSH_COMMAND).toBe(`ssh -F ${JSON.stringify(join(f.home, '.ssh', 'config'))}`);
  // A subscription login keeps the user's own HOME.
  const login=resolveProfileLaunch(f.input);
  expect(login.env.HOME).toBe(f.home);
  expect(login.env.GIT_CONFIG_GLOBAL).toBeUndefined();
});

it.each(['codex','claude','antigravity'] as const)('R34 governed %s provider uses a separate host-owned state and only the actual selected credential',kind=>{
  const f=fixture();mkdirSync(f.input.userData);
  writeFileSync(join(f.home,'.gitconfig'),'[user]\nname = OrdinaryFixture\n');
  mkdirSync(join(f.home,'.ssh'));writeFileSync(join(f.home,'.ssh','config'),'Host ordinary-fixture\n');
  const provider={id:'p',name:'Fixture',preset:null,endpoints:{responses:'http://127.0.0.1:9/v1',anthropic:'http://127.0.0.1:9',gemini:'http://127.0.0.1:9'},authType:'bearer' as const,hasKey:true,identityRevision:1,models:[{id:'a',name:'a',offline:false,contextWindow:null,availability:{claude:'untested' as const,codex:'untested' as const,antigravity:'untested' as const}}],recommended:{},refreshedAt:null};
  const cfg={...config,kind,source:'provider' as const,providerId:'p',models:['a'],defaultModel:'a'};
  const baseEnv={...f.input.baseEnv,RJMODEL_API_KEY:'unrelated-fixture-key',DEEPSEEK_API_KEY:'unrelated-other-fixture-key',SSH_AUTH_SOCK:'/fixture/ordinary-agent',
    ANTHROPIC_API_KEY:'ordinary-fixture-claude',OPENAI_API_KEY:'ordinary-fixture-openai',GEMINI_API_KEY:'ordinary-fixture-gemini',CLAUDE_AUTOCOMPACT_PCT_OVERRIDE:'8',
    GIT_CONFIG_GLOBAL:join(f.home,'.gitconfig'),GIT_SSH_COMMAND:'ssh fixture',HTTP_PROXY:'http://127.0.0.1:9'};
  const input={...f.input,config:cfg,tool:{...tool,kind,executable:kind},provider,key:'SCOPED_FIXTURE_PROVIDER_KEY',baseEnv};
  const ordinary=resolveProfileLaunch(input),managed=resolveProfileLaunch({...input,governed:true});
  expect(managed.stateRoot).not.toBe(ordinary.stateRoot);
  expect(managed.env.HOME).toBe(join(managed.stateRoot,'home'));
  expect(managed.env.HTTP_PROXY).toBe(baseEnv.HTTP_PROXY);
  expect(managed.env.GIT_CONFIG_GLOBAL).toBe(process.platform==='win32'?'NUL':'/dev/null');
  expect(managed.env.SSH_AUTH_SOCK).toBeUndefined();expect(managed.env.GIT_SSH_COMMAND).toBeUndefined();
  expect(managed.env.RJMODEL_API_KEY).toBeUndefined();expect(managed.env.DEEPSEEK_API_KEY).toBeUndefined();
  expect(managed.env.CLAUDE_AUTOCOMPACT_PCT_OVERRIDE).toBeUndefined();
  const credentials={codex:'OPENAI_API_KEY',claude:'ANTHROPIC_AUTH_TOKEN',antigravity:'GEMINI_API_KEY'} as const;
  expect(managed.env[credentials[kind]]).toBe(input.key);
  for(const other of Object.values(credentials))if(other!==credentials[kind])expect(managed.env[other]).toBeUndefined();
  expect(JSON.stringify(managed.env)).not.toContain('unrelated-fixture-key');
  if(kind==='claude'){
    expect(managed.env.CLAUDE_CONFIG_DIR).toBe(managed.stateRoot);expect(managed.settingSources).toEqual([]);
    expect(managed.env.CLAUDE_CODE_DISABLE_1M_CONTEXT).toBeUndefined();
    expect(ordinary.env.CLAUDE_CODE_DISABLE_1M_CONTEXT).toBe('1');
  }
  materializeAgentPlan(managed.plan,f.input.userData,f.input.cwd);
  for(const path of managed.plan.governedDirectories??[])expect(existsSync(path)).toBe(true);
  expect(existsSync(ordinary.stateRoot)).toBe(false);
  if(kind==='claude')expect(readFileSync(join(managed.stateRoot,'settings.json'),'utf8')).not.toContain(input.key);
  expect(readFileSync(join(f.home,'.gitconfig'),'utf8')).toContain('OrdinaryFixture');
  const outside=join(f.input.userData,'not-original-host-root');
  expect(()=>materializeAgentPlan({...managed.plan,governedDirectories:[outside]},f.input.userData,f.input.cwd)).toThrow('私有目录');
  expect(existsSync(outside)).toBe(false);
});

it('governed selected subscription preserves the explicit login root but never inherits the unrelated API or SSH credentials',()=>{
  const f=fixture();
  const value=resolveProfileLaunch({...f.input,governed:true,baseEnv:{...f.input.baseEnv,OPENAI_API_KEY:'wrong-ordinary-key',DEEPSEEK_API_KEY:'other-key',SSH_AUTH_SOCK:'/fixture/socket'}});
  expect(value.stateRoot).toBe(f.state);expect(value.env.CODEX_HOME).toBe(f.state);
  expect(value.env.OPENAI_API_KEY).toBeUndefined();expect(value.env.DEEPSEEK_API_KEY).toBeUndefined();expect(value.env.SSH_AUTH_SOCK).toBeUndefined();
  expect(value.compatibility).toMatchObject({source:'login',governedWorkIsolation:1,extensions:false});
});

it('A027/A038 materializes the exact author startup files without changing its provider or the original login root',()=>{
  const f=fixture();mkdirSync(f.input.userData);
  const localAuth=join(f.state,'auth.json');writeFileSync(localAuth,'synthetic ordinary login',{mode:0o600});
  const provider={id:'author-source',name:'Author fixture',preset:null,endpoints:{responses:'http://127.0.0.1:9/v1'},hasKey:true,authType:'bearer' as const,
    identityRevision:1,models:[{id:'a',name:'a',contextWindow:null,offline:false,availability:{codex:'available' as const,claude:'unavailable' as const,antigravity:'unavailable' as const}}],recommended:{},refreshedAt:null};
  const configToml='default_permissions = "fixture_author"\n';
  const permit={receiptDigest:'a'.repeat(64),commandDigest:'b'.repeat(64),codex:{profile:'fixture_author',filesystem:{},
    configSha256:createHash('sha256').update(configToml).digest('hex')}};
  const codexAuthor={permit,configToml};
  const input={...f.input,config:{...config,source:'provider' as const,providerId:provider.id,models:['a'],defaultModel:'a'},
    provider,model:'a',key:'fixture-author-provider-only',governed:true};
  const standard=resolveProfileLaunch(input),author=resolveProfileLaunch({...input,codexAuthor});
  const later=resolveProfileLaunch({...input,codexAuthor,runId:'22222222-2222-4222-a222-222222222222'});
  expect(author.stateRoot).not.toBe(standard.stateRoot);
  expect(author.env).toMatchObject({CODEX_HOME:author.stateRoot,HOME:join(author.stateRoot,'home'),OPENAI_API_KEY:input.key});
  expect(author.extraArgs).toEqual(standard.extraArgs);
  expect(author.extraArgs.join(' ')).toContain(provider.endpoints.responses);
  expect(later.stateRoot).toBe(author.stateRoot);
  expect(resolveProfileLaunch({...input,codexAuthor:{...codexAuthor,permit:{...permit,receiptDigest:'c'.repeat(64)}}}).stateRoot).not.toBe(author.stateRoot);
  expect(resolveProfileLaunch({...input,codexAuthor,provider:{...provider,identityRevision:2}}).stateRoot).not.toBe(author.stateRoot);
  expect(()=>resolveProfileLaunch({...f.input,governed:true,codexAuthor})).toThrow('本机登录状态根');
  materializeAgentPlan(author.plan,f.input.userData,f.input.cwd);
  expect(()=>materializeCodexWriterConfiguration(f.input.userData,f.state,codexAuthor)).toThrow('私有状态根');
  const assertCurrent=materializeCodexWriterConfiguration(f.input.userData,author.stateRoot,codexAuthor);
  const configFile=join(author.stateRoot,'config.toml'),envFile=join(author.stateRoot,'environments.toml');
  expect(readFileSync(configFile,'utf8')).toBe(configToml);
  expect(readFileSync(envFile,'utf8')).toBe(codexWriterEnvironmentsToml);
  expect(readFileSync(localAuth,'utf8')).toBe('synthetic ordinary login');
  const stat=lstatSync(configFile,{bigint:true});
  materializeCodexWriterConfiguration(f.input.userData,later.stateRoot,codexAuthor)();
  expect(lstatSync(configFile,{bigint:true}).ino).toBe(stat.ino);
  assertCurrent();
  renameSync(configFile,configFile+'.old');writeFileSync(configFile,configToml,{mode:0o600});
  expect(assertCurrent).toThrow('原受准配置文件已变化');
  writeFileSync(configFile,'unexpected bytes');
  expect(()=>materializeCodexWriterConfiguration(f.input.userData,author.stateRoot,codexAuthor)).toThrow('摘要不符');
  expect(readFileSync(configFile,'utf8')).toBe('unexpected bytes');
  symlinkSync(join(author.stateRoot,'not-existing'),join(author.stateRoot,'auth.json'));
  expect(()=>materializeCodexWriterConfiguration(f.input.userData,author.stateRoot,codexAuthor)).toThrow('本机登录凭据');
});

it('applies the scoped subscription writer policy only to its authorized launch',()=>{
  const f=fixture(),loginConfig=join(f.state,'config.toml'),auth=join(f.state,'auth.json');
  chmodSync(f.state,0o700);
  const loginConfigContents='cli_auth_credentials_store="file"\n';
  writeFileSync(loginConfig,loginConfigContents,{mode:0o600});
  writeFileSync(auth,'synthetic subscription',{mode:0o600});
  const checkout=join(f.home,'project with "quotes"'),profile='fixture_author';
  mkdirSync(checkout);
  const filesystem={[checkout]:'write',':minimal':'read',':root':'deny',':slash_tmp':'deny',':tmpdir':'deny'} as const;
  const policy={default_permissions:profile,permissions:{[profile]:{filesystem,network:{enabled:false}}}};
  const configToml=stringify(policy);
  const permit={receiptDigest:'a'.repeat(64),commandDigest:'b'.repeat(64),codex:{profile,filesystem,
    configSha256:createHash('sha256').update(configToml).digest('hex')}};
  const codexAuthor={permit,configToml};
  const input={...f.input,cwd:checkout,baseEnv:{...f.input.baseEnv,PATH:'/usr/bin:/bin'},governed:true,scopedCodexFileLogin:true};
  const reader=resolveProfileLaunch(input),writer=resolveProfileLaunch({...input,codexAuthor});
  expect(writer.stateRoot).toBe(f.state);
  expect(writer.codexSubscriptionProfileArgs).toEqual(reader.codexSubscriptionProfileArgs);
  const overrides=writer.extraArgs.slice(reader.extraArgs.length-2,-2);
  expect(overrides).toHaveLength(4);
  expect(overrides.filter((_,index)=>index%2===0)).toEqual(['-c','-c']);
  expect(parseToml(overrides.filter((_,index)=>index%2===1).join('\n'))).toEqual(policy);
  expect(subscriptionCatalogScope(config.id,writer,tool,checkout,'profile').key).toBe(subscriptionCatalogScope(config.id,reader,tool,checkout,'profile').key);
  expect(subscriptionCatalogScope(config.id,writer,tool,checkout).key).not.toBe(subscriptionCatalogScope(config.id,reader,tool,checkout).key);
  materializeAgentPlan(writer.plan,f.input.userData,checkout);
  expect(readFileSync(loginConfig,'utf8')).toBe(loginConfigContents);
  expect(readFileSync(auth,'utf8')).toBe('synthetic subscription');
  expect(existsSync(join(f.state,'environments.toml'))).toBe(false);
  expect(()=>resolveProfileLaunch({...input,codexAuthor:{...codexAuthor,configToml:'tampered'}})).toThrow('摘要');
  expect(()=>resolveProfileLaunch({...input,scopedCodexFileLogin:false,codexAuthor})).toThrow();
  chmodSync(auth,0o644);
  expect(()=>resolveProfileLaunch({...input,codexAuthor})).toThrow();
});

it('closes the separate Codex app/connector surface only for governed launch projections',()=>{
  const f=fixture(),file=join(f.state,'config.toml');
  const original='[features]\napps=true\n[mcp_servers.personal_fixture]\ncommand="/usr/bin/true"\n';
  writeFileSync(file,original);
  const ordinary=resolveProfileLaunch(f.input);
  const standalone=resolveProfileLaunch({...f.input,standalone:true});
  const governed=resolveProfileLaunch({...f.input,governed:true});
  expect(governed.extraArgs.slice(-2)).toEqual(['-c','features.apps=false']);
  expect(governed.extraArgs).toContain('mcp_servers={"personal_fixture"={enabled=false}}');
  expect(ordinary.extraArgs).not.toContain('features.apps=false');
  expect(standalone.extraArgs).not.toContain('features.apps=false');
  expect(readFileSync(file,'utf8')).toBe(original);
});
