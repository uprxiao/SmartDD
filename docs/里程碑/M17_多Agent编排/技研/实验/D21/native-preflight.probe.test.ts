// Exact offline native skill discovery and OS policy preflight, no model calls.
import {it,expect} from 'vitest';
import {mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {CodexAppServerInstance} from '@main/core/agent/drivers/codex-app-server';
import {prepareMethods,setupNative} from './native-config.mjs';
it('D21 plain Codex frozen methods exact discovery and Claude OS read/write scope',async()=>{
 const root=realpathSync(process.env.D21_ROOT!);expect(root.startsWith('/private/tmp/willyou-d21-')).toBe(true);
 const cwd=join(root,'preflight-work'),repo=join(root,'preflight-git');mkdirSync(cwd,{recursive:true});mkdirSync(repo,{recursive:true});
 const members=JSON.parse(readFileSync(join(import.meta.dirname,'team.json'),'utf8')).members;
 const result:any[]=[];
 for(const m of members.filter((m:any)=>m.role==='author'||m.role==='reviewer')){
  const mt=prepareMethods(root,m,'preflight-'+m.profileId);
  const cfg=setupNative({root,repoRoot:repo,member:m,taskId:'preflight-'+m.profileId,cwd,methodInfo:mt,allowGitMetadata:repo,oraclePath:join(import.meta.dirname,'oracle')});
  if(m.engine==='codex-app-server'){
   const inst=new CodexAppServerInstance();
   try{const opened=await inst.open({executable:cfg.executable,cwd,env:cfg.env,tier:'ask',model:cfg.model,extraArgs:cfg.extraArgs,skillRoots:cfg.integration.skillRoots,readOnly:m.role==='reviewer'});expect(opened.confirmed).toBe(true);result.push({member:m.profileId,confirmed:opened.confirmed,methods:mt.rows.map((x:any)=>({name:x.name,main:x.main,support:x.support,digest:x.digest})),nativeId:opened.nativeId,modelTurnCount:0});}
   finally{await inst.close();}
  }else{expect(cfg.sandboxProof?.mode).toBe(m.access);expect(cfg.sandboxProof?.markerDenied).toBe(m.access==='read');result.push({member:m.profileId,sandbox:cfg.sandboxProof,methods:mt.rows.map((x:any)=>({name:x.name,digest:x.digest})),modelTurnCount:0});}
 }
 writeFileSync(join(root,'native-preflight.json'),JSON.stringify(result,null,2));
},90000);
