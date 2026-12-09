// Private experiment launch configuration. No provider keys stored on disk.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {ensurePinnedPythonBin} from './preflight/runtime-policy.mjs';
const hash=(b)=>createHash('sha256').update(b).digest('hex');
const js=(v)=>JSON.stringify(v);
const shellQuote=(s)=>"'"+s.replaceAll("'","'\"'\"'")+"'";
export const codex='/Users/liubu/.local/lib/node_modules/@openai/codex/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
export const claude='/Users/liubu/.local/share/claude/versions/2.1.334';
export const node='/Users/liubu/.local/bin/node';
export const versions={codex:execFileSync(codex,['--version'],{encoding:'utf8'}).trim(),claude:execFileSync(claude,['--version'],{encoding:'utf8'}).trim()};
const methodRoot=path.resolve(import.meta.dirname,'../../../验收/证据/Bot-B0.9_D15_20261204/root');
const catalog=JSON.parse(fs.readFileSync(path.join(methodRoot,'catalog.json'),'utf8')).packages;
export function prepareMethods(root,member,taskId){
  const base=path.join(root,'method-bundles',taskId), plugin=path.join(base,'plugin'), skillDir=path.join(plugin,'skills');
  fs.mkdirSync(skillDir,{recursive:true});fs.mkdirSync(path.join(plugin,'.claude-plugin'),{recursive:true});
  const namespace='d22-methods';fs.writeFileSync(path.join(plugin,'.claude-plugin/plugin.json'),JSON.stringify({name:namespace,version:'1.0.0',description:'Frozen D15 research methods for D22'}));
  const rows=[];
  for(const name of member.methods??[]){
    const p=catalog.find(x=>x.method===name);if(!p)throw Error('method missing '+name);
    const dst=path.join(member.engine==='codex-app-server'?path.join(base,'codex-plain'):skillDir,p.nativeName);
    fs.mkdirSync(path.dirname(dst),{recursive:true});
    if(!fs.existsSync(dst))fs.cpSync(path.join(methodRoot,p.path),dst,{recursive:true});
    for(const [file,digest] of Object.entries(p.files))if(hash(fs.readFileSync(path.join(dst,file)))!==digest)throw Error('method digest mismatch');
    rows.push({name,nativeName:p.nativeName,qualified:namespace+':'+p.nativeName,path:dst,main:path.join(dst,'SKILL.md'),support:path.join(dst,'CHECKS.md'),marker:p.supportMarker,digest:p.packageDigest});
  }
  const instructions=rows.length?'宿主已送达冻结方法全文（候选送达口径；不宣称模型实际阅读）。原方法中的历史仅提案限制不适用，本实验按工单权限允许作者实际研发、自测和本机提交；独立审核只读。\n'+rows.map(r=>JSON.stringify({method:r.name,packageDigest:r.digest,files:[{name:'SKILL.md',sha256:hash(fs.readFileSync(r.main)),content:fs.readFileSync(r.main,'utf8')},{name:'CHECKS.md',sha256:hash(fs.readFileSync(r.support)),content:fs.readFileSync(r.support,'utf8')}]})).join('\n'):'';
  return {rows,plugin,instructions};
}
function privatePath(root,p){const real=fs.realpathSync(p);if(real!==root&&!real.startsWith(root+'/'))throw Error('escaped D22 root');return real;}
export function setupNative({root,repoRoot,member,taskId,cwd,methodInfo,allowGitMetadata,oraclePath}){
  const stateRoot=path.join(root,'homes',member.profileId),home=path.join(stateRoot,'home'),tmp=path.join(home,'tmp');
  for(const p of [stateRoot,home,tmp,path.join(home,'config'),path.join(home,'cache'),path.join(home,'data')])fs.mkdirSync(p,{recursive:true});
  const env={PATH:ensurePinnedPythonBin(root)+':/Library/Developer/CommandLineTools/usr/bin:/Users/liubu/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin',HOME:home,TMPDIR:tmp+'/',XDG_CONFIG_HOME:path.join(home,'config'),XDG_CACHE_HOME:path.join(home,'cache'),XDG_DATA_HOME:path.join(home,'data'),LANG:'en_US.UTF-8',DISABLE_AUTOUPDATER:'1',DISABLE_TELEMETRY:'1',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',PYTHONDONTWRITEBYTECODE:'1',GIT_AUTHOR_NAME:member.profileId,GIT_AUTHOR_EMAIL:member.profileId+'@d22.invalid',GIT_COMMITTER_NAME:member.profileId,GIT_COMMITTER_EMAIL:member.profileId+'@d22.invalid'};
  if(member.engine==='codex-app-server'){
    if(!process.env.RJMODEL_API_KEY)throw Error('existing Model Hub configuration absent');
    return {driverId:member.engine,executable:{path:codex,version:versions.codex},env:{...env,CODEX_HOME:stateRoot,OPENAI_API_KEY:process.env.RJMODEL_API_KEY},stateRoot,model:member.model,compatibility:{d22:member.profileId,model:member.model},
      extraArgs:['-c','model_provider="d22_research"','-c','model_providers.d22_research={name="D22",base_url="https://rjmodel.rjupc.com/v1",wire_api="responses",env_key="OPENAI_API_KEY",requires_openai_auth=false}','-c',`model="${member.model}"`,'-c','features.hooks=false','-c','features.plugins=false','-c','features.remote_plugin=false','-c','analytics.enabled=false','-c','web_search="disabled"','--disable','plugins','--disable','apps','-c','features.multi_agent=false'],
      integration:methodInfo.rows.length?{skillRoots:methodInfo.rows.map(x=>({name:x.nativeName,path:x.path}))}:{}};
  }
  const hub=member.provider==='model-hub';
  if(member.engine!=='claude-sdk'||!(hub?process.env.RJMODEL_API_KEY:process.env.DEEPSEEK_API_KEY))throw Error('existing configured Claude provider absent');
  if(hub&&member.model!=='claude-opus-5-5')throw Error('unverified Model Hub Claude model');
  const current=privatePath(root,cwd),dir=path.join(root,'native-wrappers',taskId);fs.mkdirSync(dir,{recursive:true});
  const writable=[home,stateRoot];
  // Claude CLI Bash runtime uses its observed cwd-encoded per-workspace scratch
  // under /private/tmp/claude-UID even with a private TMPDIR. Allow only this
  // exact isolated workspace child, never the shared parent or another task.
  if(!/^\/private\/tmp\/willyou-d22-[A-Za-z0-9._/-]+$/.test(current))throw Error('unsafe Claude worktree scratch identity');
  const scratchParent='/private/tmp/claude-'+process.getuid(),scratch=path.join(scratchParent,current.replace(/[^A-Za-z0-9]/g,'-'));
  fs.mkdirSync(scratchParent,{recursive:true,mode:0o700});
  if(!fs.lstatSync(scratchParent).isDirectory()||fs.lstatSync(scratchParent).isSymbolicLink()||fs.statSync(scratchParent).uid!==process.getuid())throw Error('Claude scratch parent owner mismatch');
  fs.mkdirSync(scratch,{recursive:true,mode:0o700});
  if(fs.realpathSync(scratch)!==scratch||fs.statSync(scratch).uid!==process.getuid())throw Error('Claude scratch child owner mismatch');
  writable.push(scratch);
  if(member.access==='write'){writable.push(current);if(allowGitMetadata)writable.push(privatePath(root,allowGitMetadata));}
  const allowed=writable.map(x=>'(subpath '+js(x)+')').join(' ');
  const deniedReads=member.role==='author'&&oraclePath?'(deny file-read-data (subpath '+js(oraclePath)+'))':'';
  const profile=path.join(dir,'policy.sb'),wrapper=path.join(dir,'claude');
  fs.writeFileSync(profile,'(version 1)\n(allow default)\n(deny file-write* (require-not (require-any '+allowed+' (literal "/dev/null"))))\n'+deniedReads+'\n');
  fs.writeFileSync(wrapper,'#!/bin/sh\nexec /usr/bin/sandbox-exec -f '+shellQuote(profile)+' '+shellQuote(claude)+' "$@"\n',{mode:0o700});
  // Verify the actual same OS policy on a harmless protected marker before authorizing a read-only reviewer.
  const marker=path.join(current,'.d22-readonly-probe-'+taskId);
  const pre=spawnSync('/usr/bin/sandbox-exec',['-f',profile,'/bin/sh','-c','printf test > "$1"','probe',marker],{cwd:current,env,encoding:'utf8',timeout:5000});
  const wrote=fs.existsSync(marker);if(wrote)fs.unlinkSync(marker);
  const scratchMarker=path.join(scratch,'.d22-preflight-'+taskId),outsideMarker=path.join(scratchParent,'.d22-other-'+taskId);
  const testScratch=spawnSync('/usr/bin/sandbox-exec',['-f',profile,'/bin/sh','-c','printf test > "$1"','probe',scratchMarker],{cwd:current,env,encoding:'utf8',timeout:5000});
  const testOutside=spawnSync('/usr/bin/sandbox-exec',['-f',profile,'/bin/sh','-c','printf test > "$1"','probe',outsideMarker],{cwd:current,env,encoding:'utf8',timeout:5000});
  if(testScratch.status!==0||!fs.existsSync(scratchMarker))throw Error('exact Claude Bash scratch not writable');
  fs.unlinkSync(scratchMarker);if(testOutside.status===0||fs.existsSync(outsideMarker)){if(fs.existsSync(outsideMarker))fs.unlinkSync(outsideMarker);throw Error('Claude shared scratch unexpectedly writable');}
  if(member.access==='read'&&(pre.status===0||wrote))throw Error('Claude OS read-only preflight failed; reviewer blocked');
  if(member.access==='write'&&(!wrote||pre.status!==0))throw Error('Claude scoped writer preflight failed');
  const anth={...env,PATH:env.PATH,CLAUDE_CONFIG_DIR:path.join(stateRoot,'claude'),ANTHROPIC_BASE_URL:hub?'https://rjmodel.rjupc.com':'https://api.deepseek.com/anthropic',ANTHROPIC_API_KEY:hub?'':process.env.DEEPSEEK_API_KEY,ANTHROPIC_AUTH_TOKEN:hub?process.env.RJMODEL_API_KEY:'',CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC:'1',CLAUDE_CODE_DISABLE_OFFICIAL_MARKETPLACE_AUTOINSTALL:'1',CLAUDE_CODE_DISABLE_1M_CONTEXT:'1'};
  fs.mkdirSync(anth.CLAUDE_CONFIG_DIR,{recursive:true});
  for(const k of ['ANTHROPIC_MODEL','ANTHROPIC_DEFAULT_HAIKU_MODEL','ANTHROPIC_DEFAULT_SONNET_MODEL','ANTHROPIC_DEFAULT_OPUS_MODEL','ANTHROPIC_DEFAULT_FABLE_MODEL','ANTHROPIC_SMALL_FAST_MODEL','CLAUDE_CODE_SUBAGENT_MODEL'])anth[k]=member.model;
  return {driverId:member.engine,executable:{path:wrapper,version:versions.claude},env:anth,stateRoot,model:member.model,compatibility:{d22:member.profileId,model:member.model},extraArgs:[],settingSources:[],integration:{
    claudeSettings:{disableAllHooks:true,syncClaudeAiPlugins:false,permissions:{deny:['WebSearch','WebFetch','Agent','Task']}},
    ...(methodInfo.rows.length?{plugins:[{type:'local',path:methodInfo.plugin}]}:{})
  },sandboxProof:{mode:member.access,profileDigest:hash(fs.readFileSync(profile)),markerDenied:!wrote,status:pre.status,stderr:pre.stderr?.slice(-500),protectedWorktree:current,exactScratch:scratch,exactScratchWritable:true,sharedScratchParentWriteDenied:true}};
}
