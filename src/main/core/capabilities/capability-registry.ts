import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { eq,ne } from 'drizzle-orm';
import type { AppDb } from '../../db/client';
import { capabilityRegistry, capabilityRegistryPreferences } from '../../db/schema';
import type { BotMethodRegistryInfo,CapabilityRegistryView, ManagedCapabilityView, SkillCollectionChoices, SkillCollectionMember } from '@shared/managed-capabilities';
import { discoverCapabilities, type DiscoveryContext } from './discovery';
import type { DiscoveredCapability } from '@shared/capabilities';
import { applyMcpNativePolicy, mcpReferenceNames, McpSourceError, parseMcpSource, resolveMcpSource, validateManagedMcpDefinition, type McpSource, type McpNativePolicy } from './mcp-source';
import { skillAdapters } from './skill-adapters';
import { skillCollection } from './skill-collections';
import type { Runner } from '@shared/types';

const skillAgents = skillAdapters.map(({ runner, label }) => ({ runner, label }));

type Row = typeof capabilityRegistry.$inferSelect;
export interface CapabilityScanContext extends DiscoveryContext { projectRoot?: string; configurationId?:string; sourceEnvironment?:Record<string,string>;secretEnvNames?:string[] }
export interface PluginSkillSource {appId:string;pluginName:string;id:string;path:string;version:string;enabled:boolean}
const hostNames = new Set(['smartdd-project-context','smartdd-project-db-diagnostics','smartdd-remote-password-ssh','willyou-project-db-diagnostics','willyou-remote-password-ssh']);
const physical = (p:string) => {try{return realpathSync(p);}catch{return resolve(p);}};
function sourceIdentity(item:DiscoveredCapability,context:CapabilityScanContext,definition?:Record<string,unknown>,policy?:McpNativePolicy){
  // CLI-native plugin resources are external sources the user can adopt. Only
  // hook-provided WillYou plugin skills below use the protected `plugin` scope.
  const sourceScope:ManagedCapabilityView['sourceScope']=hostNames.has(item.name)?'host':(item.projectRoot||item.source.includes('project'))?'project':'user';
  const localRoot=item.path.match(/^(.*?)\/(?:\.claude|\.agents|\.codex)\//)?.[1]??(item.path.endsWith('/.mcp.json')?dirname(item.path):null);
  const projectRoot=sourceScope==='project'?physical(item.projectRoot??localRoot??context.projectRoot??context.cwd):null;
  const inlineIdentity=item.kind==='mcp'?context.configurationId??(item.path==='profile arguments'?createHash('sha256').update(JSON.stringify(context.args??[])).digest('hex'):null):null;
  const key=[item.kind,resolve(item.path),item.kind==='mcp'?item.name:null,projectRoot,inlineIdentity];
  let environmentIdentity:unknown=null;
  if(item.kind==='mcp'&&definition){
    try{
      const source=parseMcpSource(item.name,item.runner,definition),names=new Set(mcpReferenceNames(source,context.sourceEnvironment??{}));
      // A bare command is looked up in the source launch PATH. Environment
      // unrelated to this MCP (for example another model key) must not create
      // duplicate capabilities. Secret references cannot be compared by scan.
      if(source.command&&!source.command.includes('/'))names.add('PATH');
      environmentIdentity=[...names].sort().map(name=>[name,context.secretEnvNames?.includes(name)?['saved-secret',context.configurationId]:context.sourceEnvironment?.[name]??null]);
    }catch{
      // Unsupported declarations cannot be converted in any context. A shared
      // physical file must still appear once; inline definitions retain their
      // separate profile identity below. No values are compared or persisted.
      environmentIdentity=['unparsed'];
    }
  }
  const policyIdentity=policy?{...policy,allow:policy.allow.filter(x=>x==='*'||x.startsWith('mcp__')),deny:policy.deny.filter(x=>x==='*'||x.startsWith('mcp__')),ask:policy.ask.filter(x=>x==='*'||x.startsWith('mcp__'))}:null;
  return {sourceScope,projectRoot,id:createHash('sha256').update(JSON.stringify(key)).digest('hex'),canonical:JSON.stringify([item.kind,physical(item.path),item.kind==='mcp'?item.name:null,projectRoot,item.path==='profile arguments'?inlineIdentity:null,environmentIdentity,policyIdentity])};
}

/** A generated link is not a new source. Ownership requires both the journal and
 * the exact current inode/readlink, never just a familiar name or path prefix. */
function managedLink(file:string):boolean {
  try {
    const target=dirname(file),s=lstatSync(target);
    if(!s.isSymbolicLink())return false;
    const journalPath=join(dirname(target),'.willyou-managed.json'),jstat=lstatSync(journalPath);
    if(!jstat.isFile()||jstat.isSymbolicLink()||jstat.size>1024*1024)return false;
    const j=JSON.parse(readFileSync(journalPath,'utf8'));
    const e=j?.owner==='WillYou'&&j?.schema===1?j.entries?.[target.split('/').at(-1)!]:null;
    return Boolean(e&&e.inode===s.ino&&e.device===s.dev&&e.source===readlinkSync(target));
  }catch{return false;}
}

/** Persist discovery and user decisions without storing raw MCP configuration.
 * The caller supplies trusted contexts; renderer input never chooses scan roots.
 * A managed row records consent, not a claim that a CLI loaded the capability.
 */
export class CapabilityRegistryService {
  private targetIssues=new Map<string,ManagedCapabilityView['targetIssues']>();
  constructor(private readonly db:AppDb,private readonly contexts:()=>CapabilityScanContext[],private readonly now=()=>Date.now(),private readonly hooks:{revoke?:(id:string)=>void;afterScan?:()=>void;pluginSkills?:()=>PluginSkillSource[];botMethod?:(id:string)=>BotMethodRegistryInfo|null}={}){
    this.db.insert(capabilityRegistryPreferences).values({id:1,autoManage:false}).onConflictDoNothing().run();
  }
  list():CapabilityRegistryView {
    const rows=this.db.select().from(capabilityRegistry).all();
    const pluginItems:ManagedCapabilityView[]=(this.hooks.pluginSkills?.()??[]).map(item=>({id:createHash('sha256').update(JSON.stringify(['plugin',item.appId,item.id])).digest('hex'),kind:'skill',name:item.id,runner:'codex',sourcePath:item.path,sourceScope:'plugin',projectRoot:null,sourceLabel:item.pluginName,version:item.version,managed:false,enabled:item.enabled,autoApprove:false,present:true,status:'plugin',issues:[],loaded:'unverified'}));
    const items=[...rows.map(row=>this.view(row,rows)),...pluginItems];
    const controlledGroups=new Set(items.filter(x=>x.collection&&(x.skillTargets!==undefined||x.status==='conflict')).map(x=>x.collection!.groupId));
    for(const item of items)if(item.status==='new')item.bulkEligible=!item.skillTargets&&(!item.collection||!controlledGroups.has(item.collection.groupId));
    return {items,skillAgents,autoManage:this.db.select().from(capabilityRegistryPreferences).get()?.autoManage??false,newCount:items.filter(x=>x.status==='new'&&x.bulkEligible).length};
  }
  scan():CapabilityRegistryView {
    const found=new Map<string,Omit<Row,'managed'|'enabled'|'autoApprove'|'discoveredAt'|'skillTargets'>>(),at=this.now();
    const previous=this.db.select().from(capabilityRegistry).all(),knownIds=new Set(previous.map(x=>x.id)),seenSources=new Map<string,string>();
    const targetIssues=new Map<string,ManagedCapabilityView['targetIssues']>();
    const projectGit=new Map<string,'repository'|'none'|'unverified'>();
    for(const context of this.contexts()){
      const definitions=new Map<DiscoveredCapability,{definition:Record<string,unknown>;policy?:McpNativePolicy}>();
      for(const item of discoverCapabilities({...context,onMcpDefinition:(item,definition,policy)=>definitions.set(item,{definition,policy})})){
        if(item.kind==='skill'&&managedLink(item.path))continue;
        const raw=definitions.get(item);
        const {sourceScope,projectRoot,id,canonical}=sourceIdentity(item,context,raw?.definition,raw?.policy);
        // A source visible through several CLI/root scans has one record. Keep
        // the original user alias in sourcePath so updates/deletion follow it.
        const seen=seenSources.get(canonical);
        if(seen){
          // Prefer an existing selected alias, so an installer replacing its
          // symlink/version directory does not silently lose the user's consent.
          if(!previous.some(x=>x.id===id&&x.managed)||previous.some(x=>x.id===seen&&x.managed))continue;
          found.delete(seen);
        }
        seenSources.set(canonical,id);
        if(found.has(id))continue;
        if(raw){
          const diagnostics:NonNullable<ManagedCapabilityView['targetIssues']>={};
          for(const target of ['claude','codex'] as const)try{
            const source=applyMcpNativePolicy(parseMcpSource(item.name,item.runner,raw.definition),raw.policy);
            if(item.enabled===false)source.enabled=false;
            resolveMcpSource(source,context.sourceEnvironment??{},target);
            if(target==='claude'&&source.allowedTools!==null)throw new McpSourceError('来源工具白名单尚不能等价转换到 Claude Code；请在目标 CLI 单独配置');
          }catch(error){
            diagnostics[target]=error instanceof McpSourceError?error.variable&&context.secretEnvNames?.includes(error.variable)?'所需来源变量将在启动时核验':error.message:'来源配置需在 CLI 中修复';
          }
          targetIssues.set(id,diagnostics);
        }
        const issues=[...item.issues,...(item.enabled===false?['source_disabled']:[])];
        if(item.kind==='skill'&&projectRoot){
          if(!projectGit.has(projectRoot)){
            const probe=spawnSync('git',['-C',projectRoot,'rev-parse','--git-path','info/exclude'],{encoding:'utf8',timeout:5000,maxBuffer:128*1024,env:{PATH:process.env.PATH??'/usr/bin:/bin',HOME:projectRoot,LANG:'C',LC_ALL:'C',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_OPTIONAL_LOCKS:'0'}});
            projectGit.set(projectRoot,probe.status===0?'repository':/not a git repository/.test(probe.stderr??'')?'none':'unverified');
          }
          const git=projectGit.get(projectRoot);
          if(git==='none')issues.push('project_not_git');
          else if(git==='unverified')issues.push('project_git_unverified');
        }
        found.set(id,{id,kind:item.kind,name:item.name,runner:item.runner,sourcePath:item.path,sourceScope,projectRoot,sourceLabel:item.source,version:item.version,
          collectionJson:item.kind==='skill'&&sourceScope!=='host'?JSON.stringify(skillCollection(item.path,item.runner,projectRoot)):null,
          validity:item.validity,issues:JSON.stringify(issues),present:true,scannedAt:at});
      }
    }
    this.db.transaction(()=>{
      // Only a completed scan marks absence. Parsing failures stay visible as
      // their own invalid rows; managed sources are retained as tombstones.
      this.db.update(capabilityRegistry).set({present:false,scannedAt:at}).where(ne(capabilityRegistry.sourceScope,'bot-method')).run();
      for(const item of found.values())this.db.insert(capabilityRegistry).values({...item,managed:false,enabled:true,autoApprove:false,discoveredAt:at})
        .onConflictDoUpdate({target:capabilityRegistry.id,set:item}).run();
      if(this.list().autoManage)this.adoptAvailable(new Set([...found.keys()].filter(id=>!knownIds.has(id))));
    });
    this.targetIssues=targetIssues;this.hooks.afterScan?.();return this.list();
  }
  setAutoManage(enabled:boolean):CapabilityRegistryView {
    if(typeof enabled!=='boolean')throw new Error('自动纳管设置无效');
    this.db.insert(capabilityRegistryPreferences).values({id:1,autoManage:enabled}).onConflictDoUpdate({target:capabilityRegistryPreferences.id,set:{autoManage:enabled}}).run();
    return this.list();
  }
  adoptAll():CapabilityRegistryView {this.db.transaction(()=>this.adoptAvailable());return this.list();}
  adoptSelected(ids: string[]): CapabilityRegistryView {
    if (!Array.isArray(ids) || ids.length > 2000 || ids.some(id=>typeof id!=='string')) throw new Error('纳管范围无效');
    this.db.transaction(()=>this.adoptAvailable(new Set(ids)));return this.list();
  }
  adoptCollection(groupId: string, choices: SkillCollectionChoices): CapabilityRegistryView {
    if (typeof groupId!=='string' || !choices || typeof choices!=='object' || Array.isArray(choices)) throw new Error('集合选择无效');
    const runners = skillAgents.map(a=>a.runner);
    if (Object.keys(choices).some(key=>!runners.includes(key as Runner)) || runners.some(r=>choices[r]!==null&&typeof choices[r]!=='string')) throw new Error('请选择所有目标的来源或不纳管');
    const all = this.list().items;
    const invalidIds=new Set(this.db.select().from(capabilityRegistry).all().filter(x=>x.validity==='invalid').map(x=>x.id));
    const group = all.filter(x=>x.collection?.groupId===groupId && x.kind==='skill');
    if (!group.length) throw new Error('集合已不存在，请重新扫描');
    const targets = new Map<string,Runner[]>();
    for (const runner of runners) {
      const sourceId=choices[runner]; if (!sourceId) continue;
      const members=group.filter(x=>x.collection?.sourceId===sourceId&&x.present);
      if (!members.length || members.some(x=>invalidIds.has(x.id) || x.issues.includes('source_disabled') || x.issues.includes('skill_target_conflict') || x.issues.includes('skill_metadata_missing') || x.issues.includes('skill_parse_failed') || x.status==='invalid')) throw new Error('所选来源已失效或存在目标冲突，请重新扫描');
      const native=group.filter(x=>x.runner===runner&&x.present);
      if (native.length && native.some(x=>x.collection?.sourceId!==sourceId)) throw new Error('目标执行器已有不同来源，保留原件；请选择其原生集合');
      if (new Set(members.map(x=>x.name)).size!==members.length) throw new Error('集合来源内有重复名称');
      for (const member of members) {
        if (all.some(x=>x.id!==member.id&&x.present&&x.kind==='skill'&&x.name===member.name&&x.collection?.groupId!==groupId&&!['host','plugin'].includes(x.sourceScope)&&(!x.projectRoot||!member.projectRoot||x.projectRoot===member.projectRoot))) throw new Error(`集合技能 ${member.name} 存在其他同名来源`);
        targets.set(member.id,[...(targets.get(member.id)??[]),runner]);
      }
    }
    const changed = group.filter(x=>JSON.stringify(x.skillTargets??[])!==JSON.stringify(targets.get(x.id)??[]) || x.managed!==targets.has(x.id)||targets.has(x.id)&&!x.enabled);
    for (const item of changed) if (item.managed) this.hooks.revoke?.(item.id);
    this.db.transaction(()=>{
      for (const item of changed) this.db.update(capabilityRegistry).set({managed:targets.has(item.id),skillTargets:JSON.stringify(targets.get(item.id)??[]),...(targets.has(item.id)?{enabled:true}:{})}).where(eq(capabilityRegistry.id,item.id)).run();
    });
    return this.list();
  }
  private adoptAvailable(only?:Set<string>){
    for(const item of this.list().items)if(item.status==='new'&&item.bulkEligible&&(!only||only.has(item.id)))this.db.update(capabilityRegistry).set({managed:true}).where(eq(capabilityRegistry.id,item.id)).run();
  }
  setManaged(id:string,managed:boolean):CapabilityRegistryView {
    if(typeof managed!=='boolean')throw new Error('纳管设置无效');
    const item=this.list().items.find(x=>x.id===id);if(!item)throw new Error('能力已不存在，请重新扫描');
    if(['plugin','host','bot-method'].includes(item.sourceScope))throw new Error('此能力由插件或宿主管理');
    if(item.skillTargets||managed&&item.collection&&item.bulkEligible===false)throw new Error('请在集合中选择目标执行器');
    if(managed&&item.status!=='new'&&item.status!=='managed')throw new Error('请先处理来源异常或同名冲突');
    if(!managed)this.hooks.revoke?.(id);
    this.db.update(capabilityRegistry).set({managed,...(!managed?{autoApprove:false,skillTargets:null}:{})}).where(eq(capabilityRegistry.id,id)).run();return this.list();
  }
  setEnabled(id:string,enabled:boolean):CapabilityRegistryView {
    if(typeof enabled!=='boolean')throw new Error('启用设置无效');const row=this.requireManaged(id);if(row.sourceScope==='bot-method')throw new Error('官方方法随产品维护；请在 Bot 配置中挂载或移除');if(row.skillTargets)throw new Error('请在集合中管理完整来源');
    if(!enabled)this.hooks.revoke?.(id);
    this.db.update(capabilityRegistry).set({enabled}).where(eq(capabilityRegistry.id,row.id)).run();return this.list();
  }
  setAutoApprove(id:string,approved:boolean):CapabilityRegistryView {
    if(typeof approved!=='boolean')throw new Error('审批设置无效');const row=this.requireManaged(id);if(row.kind!=='mcp')throw new Error('只有 MCP 可以配置工具审批');
    this.db.update(capabilityRegistry).set({autoApprove:approved}).where(eq(capabilityRegistry.id,id)).run();return this.list();
  }
  selected(projectRoot?:string, runner?:Runner):ManagedCapabilityView[]{
    const root=projectRoot?physical(projectRoot):null;
    const all=this.list().items;
    const applicable=all.filter(x=>x.present&&(!x.projectRoot||x.projectRoot===root)&&x.sourceScope!=='bot-method'&&!['host','plugin','invalid'].includes(x.status));
    return applicable.filter(x=>{
      if (!x.managed || !x.enabled || x.issues.includes('source_disabled')) return false;
      const other=applicable.filter(y=>y.id!==x.id&&y.kind===x.kind&&y.name===x.name);
      if (!x.skillTargets) return other.length===0;
      if (!runner || !x.skillTargets.includes(runner) || !x.collection || x.issues.includes('skill_target_conflict')) return false;
      if(all.some(y=>y.collection?.sourceId===x.collection?.sourceId&&y.skillTargets?.includes(runner)&&(!y.present||!y.enabled||y.status==='invalid'||y.status==='conflict')))return false;
      return other.every(y=>y.collection?.groupId===x.collection?.groupId && !y.skillTargets?.includes(runner) && y.runner!==runner);
    });
  }
  /** Fresh main-process resolution only. Raw MCP values are neither persisted
   * nor included in any renderer-safe registry view or task snapshot. */
  resolveMcpSource(id:string,requireKnownFields=false):{source:McpSource;environment:Record<string,string>;configurationId?:string;secretEnvNames?:string[]}|null {
    const row=this.db.select().from(capabilityRegistry).where(eq(capabilityRegistry.id,id)).get();
    if(!row||row.kind!=='mcp'||!row.managed||!row.enabled||!row.present)return null;
    for(const context of this.contexts()){
      let match:{source:McpSource;environment:Record<string,string>;configurationId?:string;secretEnvNames?:string[]}|null=null;
      discoverCapabilities({...context,onMcpDefinition:(item,definition,policy)=>{
        if(sourceIdentity(item,context,definition,policy).id!==id)return;
        if(requireKnownFields)validateManagedMcpDefinition(item.runner,definition);
        const source=applyMcpNativePolicy(parseMcpSource(item.name,item.runner,definition),policy);
        if(item.enabled===false)source.enabled=false;
        match={source,environment:{...context.sourceEnvironment},secretEnvNames:context.secretEnvNames??[],...(context.configurationId?{configurationId:context.configurationId}:{})};
      }});
      if(match)return match;
    }
    return null;
  }
  private requireManaged(id:string){const row=this.db.select().from(capabilityRegistry).where(eq(capabilityRegistry.id,id)).get();if(!row?.managed)throw new Error('请先纳管此能力');return row;}
  private view(row:Row,all:Row[]):ManagedCapabilityView {
    const issues:string[]=JSON.parse(row.issues);
    const sourceScope=row.sourceScope as ManagedCapabilityView['sourceScope'];
    if(sourceScope==='bot-method'){
      const method=this.hooks.botMethod?.(row.id),available=!!method?.available&&row.managed&&row.enabled&&row.present&&row.validity==='valid';
      return {id:row.id,kind:'skill',name:row.name,runner:row.runner as ManagedCapabilityView['runner'],sourceScope,sourcePath:row.sourcePath,sourceLabel:row.sourceLabel,projectRoot:null,
        version:row.version,managed:row.managed,enabled:row.enabled,autoApprove:false,present:available,status:available?'managed':'invalid',issues:available?[]:['bot_package_unverified'],loaded:'unverified',...(method?{botMethod:{...method,available}}:{})};
    }
    // Discovery sees SKILL.md files, but a user's plain file or dangling link
    // at the future Codex target must also block adoption. This check is read-only
    // and runs on every view so removing/replacing a target is reflected promptly.
    let targetConflict=false;
    if(row.kind==='skill'&&row.projectRoot&&!['host','plugin','bot-method'].includes(sourceScope)){
      const target=join(row.projectRoot,'.agents/skills',row.name);
      try{lstatSync(target);targetConflict=physical(target)!==physical(dirname(row.sourcePath));}
      catch(error){targetConflict=(error as NodeJS.ErrnoException).code!=='ENOENT';}
      if(targetConflict)issues.push('skill_target_conflict');
    }
    const conflict=targetConflict||all.some(other=>other.id!==row.id&&other.present&&other.kind===row.kind&&other.name===row.name&&
      !['host','plugin','bot-method'].includes(other.sourceScope)&&(!row.projectRoot||!other.projectRoot||row.projectRoot===other.projectRoot));
    const collection = row.collectionJson ? JSON.parse(row.collectionJson) as SkillCollectionMember | null : null;
    const skillTargets = row.skillTargets ? JSON.parse(row.skillTargets) as Runner[] : undefined;
    const explicit = !!collection && !!skillTargets?.length && row.managed && !targetConflict && !all.some(other=>other.id!==row.id&&other.present&&other.kind===row.kind&&other.name===row.name&&
      !['host','plugin','bot-method'].includes(other.sourceScope)&&(!row.projectRoot||!other.projectRoot||row.projectRoot===other.projectRoot)&&(!other.collectionJson||(JSON.parse(other.collectionJson) as SkillCollectionMember|null)?.groupId!==collection.groupId));
    const present=row.present&&(row.kind==='mcp'||existsSync(row.sourcePath));
    const status:ManagedCapabilityView['status']=sourceScope==='host'?'host':sourceScope==='plugin'?'plugin':!present?'missing':conflict&&!explicit?'conflict':row.validity==='invalid'||issues.includes('source_disabled')?'invalid':row.managed?'managed':'new';
    return {id:row.id,kind:row.kind as 'skill'|'mcp',name:row.name,runner:row.runner as ManagedCapabilityView['runner'],sourcePath:row.sourcePath,sourceScope,projectRoot:row.projectRoot,sourceLabel:row.sourceLabel,version:row.version,managed:row.managed,enabled:row.enabled,autoApprove:row.autoApprove,present,status,issues,loaded:'unverified',...(collection?{collection}:{}),...(skillTargets?{skillTargets}:{}),...(row.kind==='mcp'?{targetIssues:this.targetIssues.get(row.id)??{}}:{})};
  }
}
