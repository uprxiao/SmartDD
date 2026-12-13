// D22 deterministic host-owned test runner. No model invocation; exact Git snapshot, no external writes/network.
import {existsSync,mkdtempSync,mkdirSync,realpathSync,readFileSync,writeFileSync,statSync,lstatSync,symlinkSync,readlinkSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import path from 'node:path';
import {createHash} from 'node:crypto';
export const GIT='/Library/Developer/CommandLineTools/usr/bin/git';
export const PYTHON='/Library/Developer/CommandLineTools/usr/bin/python3';
export const PYTHON_VERSION='Python 3.9.6';
const hash=b=>createHash('sha256').update(b).digest('hex');
const requirePath=(root,p)=>{
 const r=realpathSync(root),target=realpathSync(p);
 if(!r.startsWith('/private/tmp/willyou-d22-')||!(target===r||target.startsWith(r+'/')))throw Error('D22 private fixture path required');
 return target;
};
export function ensurePinnedPythonBin(root){
 const r=realpathSync(root);
 if(!r.startsWith('/private/tmp/willyou-d22-'))throw Error('D22 private root required');
 const dir=path.join(r,'pinned-python-bin');mkdirSync(dir,{recursive:true,mode:0o700});
 if(!lstatSync(dir).isDirectory()||lstatSync(dir).isSymbolicLink()||realpathSync(dir)!==dir)throw Error('unsafe private Python shim directory');
 const shim=path.join(dir,'python3');
 try{symlinkSync(PYTHON,shim);}catch(e){if(e.code!=='EEXIST')throw e;}
 if(!lstatSync(shim).isSymbolicLink()||readlinkSync(shim)!==PYTHON||realpathSync(shim)!==realpathSync(PYTHON))throw Error('private Python shim drift');
 const version=execFileSync(PYTHON,['--version'],{env:{PATH:'/usr/bin:/bin'},encoding:'utf8',timeout:5000}).trim();
 if(version!==PYTHON_VERSION)throw Error('D22 frozen Python version drift: '+version);
 return dir;
}
function gitText(cwd,args,env){return execFileSync(GIT,args,{cwd,env,encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024}).trim();}
export function makeReviewPolicy({root,baseDir}){
 const r=realpathSync(root);if(!r.startsWith('/private/tmp/willyou-d22-'))throw Error('D22 private root required');
 const base=requirePath(r,baseDir),scratch=path.join(base,'tmp'),home=path.join(base,'home');
 for(const p of [scratch,home])mkdirSync(p,{recursive:true,mode:0o700});
 requirePath(r,scratch);requirePath(r,home);
 const q=JSON.stringify;
 const sb=path.join(base,'review-policy.sb');
 // Same documented write boundary for both engines' host-owned review tests. Process receives no API credentials.
 const policy='(version 1)\n(allow default)\n(deny file-write* (require-not (require-any (subpath '+q(scratch)+') (subpath '+q(home)+') (literal "/dev/null"))))\n(deny network-outbound (require-not (remote ip "localhost:*")))\n(deny network-bind (require-not (local ip "localhost:*")))\n';
 writeFileSync(sb,policy);
 const env={PATH:ensurePinnedPythonBin(r)+':/Library/Developer/CommandLineTools/usr/bin:/usr/bin:/bin',HOME:home,TMPDIR:scratch+'/',XDG_CONFIG_HOME:home,XDG_CACHE_HOME:home,GIT_CONFIG_GLOBAL:'/dev/null',GIT_CONFIG_NOSYSTEM:'1',GIT_OPTIONAL_LOCKS:'0',PYTHONDONTWRITEBYTECODE:'1',PYTHONNOUSERSITE:'1',NO_PROXY:'127.0.0.1,localhost',LANG:'en_US.UTF-8'};
 const run=(cwd,exe,args,{timeout=120000}={})=>{
   requirePath(r,cwd);
   const p=spawnSync('/usr/bin/sandbox-exec',['-f',sb,exe,...args],{cwd,env,encoding:'utf8',timeout,maxBuffer:8*1024*1024});
   return {status:p.status,signal:p.signal,error:p.error?String(p.error.message).slice(0,1000):null,stdout:p.stdout??'',stderr:p.stderr??''};
 };
 return {profile:sb,scratch,home,env,run,digest:hash(policy)};
}
function validateTree(cwd,sha,env) {
 // Avoid extracting symlink/submodule trees and traversal/nonportable paths.
 const listing=execFileSync(GIT,['ls-tree','-rz','--full-tree',sha],{cwd,env,maxBuffer:4*1024*1024}).toString('utf8').split('\0').filter(Boolean);
 if(listing.length>512)throw Error('oversized exact tree');
 for(const line of listing){
   const split=line.indexOf('\t');const meta=line.slice(0,split),f=line.slice(split+1);
   if(split<0||!/^100(?:644|755) blob [a-f0-9]{40}$/.test(meta)||f.includes('\\')||f.split('/').some(x=>!x||x==='.'||x==='..'||x.toLowerCase()==='.git')||f.startsWith('/'))throw Error('invalid isolated snapshot entry');
 }
 return listing.length;
}
export function runReviewSnapshot({root,authorPath,sha,selectedAC=[],oracleDir,reviewTestCommands}){
 const r=realpathSync(root),cwd=requirePath(r,authorPath);
 if(!/^[a-f0-9]{40}$/.test(sha))throw Error('exact SHA required');
 if(!Array.isArray(selectedAC)||new Set(selectedAC).size!==selectedAC.length||selectedAC.some(s=>!/^AC(?:0[1-9]|1[0-9]|2[0-8])$/.test(s)))throw Error('invalid AC selection');
 const base=mkdtempSync(path.join(r,'review-snapshot-')),p=makeReviewPolicy({root:r,baseDir:base}),snapshot=path.join(base,'source');
 const {env,run}=p;
 if(gitText(cwd,['rev-parse','HEAD'],env)!==sha)throw Error('HEAD cannot be reviewed at stale SHA');
 const before=gitText(cwd,['status','--porcelain=v1','--untracked-files=all'],env);if(before)throw Error('review candidate worktree dirty');
 const n=validateTree(cwd,sha,env);mkdirSync(snapshot);
 const archive=execFileSync(GIT,['archive','--format=tar',sha],{cwd,env,maxBuffer:8*1024*1024,timeout:30000});
 execFileSync('/usr/bin/tar',['-xf','-','-C',snapshot],{input:archive,maxBuffer:1024*1024,timeout:30000});
 const markers=path.join(snapshot,'.d22-protected-probe');
 const denial=run(snapshot,'/bin/sh',['-c','printf x > "$1"','probe',markers]);
 if(denial.status===0||existsSync(markers))throw Error('snapshot write boundary preflight failed');
 const scratch=run(snapshot,PYTHON,['-B','-I','-c','import tempfile,pathlib; p=pathlib.Path(tempfile.mkstemp()[1]); p.write_text("ok"); assert p.read_text()=="ok"; p.unlink()']);
 if(scratch.status!==0)throw Error('snapshot scratch preflight failed');
 const commands=reviewTestCommands??[['-m','unittest','discover','-s','tests']];
 // Candidate config declares Python argv arrays only (never shell fragments).
 if(!Array.isArray(commands)||commands.some(c=>!Array.isArray(c)||c.some(v=>typeof v!=='string')))throw Error('review command config invalid');
 const authorTestsList=commands.map(args=>({args,...run(snapshot,PYTHON,['-B',...args])}));
 const authorTests=authorTestsList.length===1?authorTestsList[0]:{status:authorTestsList.every(t=>t.status===0)?0:1,stdout:authorTestsList.map(t=>t.stdout).join('\n'),stderr:authorTestsList.map(t=>t.stderr).join('\n')};
 const selected=selectedAC.slice().sort();
 const objectiveResult=selected.length&&oracleDir?run(snapshot,PYTHON,['-B','-I',path.join(realpathSync(oracleDir),'run_oracle.py'),'--project',snapshot,'--ac',...selected]):null;
 let objective=null;
 if(objectiveResult){let details=null;try{details=JSON.parse(objectiveResult.stdout);}catch{}objective={...(details??{}),status:objectiveResult.status,signal:objectiveResult.signal,error:objectiveResult.error,stderr:objectiveResult.stderr};}
 const after=gitText(cwd,['status','--porcelain=v1','--untracked-files=all'],env);
 const worktreeUnchanged=gitText(cwd,['rev-parse','HEAD'],env)===sha&&before===after;
 if(!worktreeUnchanged)throw Error('protected author worktree changed');
 const result={sha,python:{path:PYTHON,version:PYTHON_VERSION},archiveSHA256:hash(archive),snapshot,snapshotFileCount:n,policySHA256:p.digest,policyPath:p.profile,authorTests,authorTestsList,selectedAC:selected,objective,worktreeUnchanged,writeProbeDenied:true,scratchWritable:true,scope:'exact Git archive, host test subprocess no model; write only private scratch/home, loopback network only'};
 writeFileSync(path.join(base,'receipt.json'),JSON.stringify(result,null,2)+'\n');
 return result;
}
