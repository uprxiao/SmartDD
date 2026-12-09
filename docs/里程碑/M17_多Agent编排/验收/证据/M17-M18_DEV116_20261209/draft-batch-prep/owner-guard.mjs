/** Read-only exact identity check for the already owned actual test App. */
import assert from 'node:assert/strict';
import {lstatSync,statSync,realpathSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {root,rootMode,source,appPath,exe,systemHome,fileHash} from './contract.mjs';
export const helper=join(appPath,'Contents/Resources/native/willyou-process-identity');
assert.equal(fileHash(helper),'5958e696d973ee8e304333442dc4c55d58402f22a8714af164c6b182fb3d3080');
export function readOwnedBirth(pid){
 assert(Number.isSafeInteger(pid)&&pid>1);
 const result=JSON.parse(execFileSync(helper,[String(pid)],{encoding:'utf8',timeout:2000,maxBuffer:4096,stdio:['ignore','pipe','ignore']}));
 assert(result.schema===1&&result.state==='running'&&result.pid===pid&&/^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/.test(result.startedAt));
 return result.startedAt;
}
export function sameOwnedDraftApp(a){
 assert(['preflight','live'].includes(rootMode)&&a&&Number.isSafeInteger(a.pid)&&a.pid>1&&a.exe===exe&&
  a.data===join(root,'userData')&&a.home===systemHome&&a.cliHome===join(root,'cli-home')&&a.cwd===source&&a.packaged===true&&
  /^darwin-proc-v1:[1-9][0-9]*:[0-9]+$/.test(a.nativeBirth));
 for(const p of [a.data,a.cliHome]){
  const s=lstatSync(p);assert(s.isDirectory()&&!s.isSymbolicLink()&&!(s.mode&0o077)&&realpathSync(p)===p&&s.uid===process.getuid());
 }
 const st=statSync(a.data,{bigint:true});assert.deepEqual(a.dataIdentity,{dev:String(st.dev),ino:String(st.ino)});
 const got=execFileSync('/bin/ps',['-p',String(a.pid),'-o','pid=,lstart=,comm='],{encoding:'utf8',timeout:4000,maxBuffer:8192,stdio:['ignore','pipe','ignore']}).trim();assert.equal(got,a.owner);
 // Existing actual native helper schema3 verifies birth/image/uid. Its FD
 // list intentionally only covers known Codex file names; do not use list
 // content as smartdd.db or account proof; do not log/read any file paths.
 const n=JSON.parse(execFileSync(helper,['--sqlite-files',String(a.pid),a.nativeBirth,exe],{encoding:'utf8',timeout:2000,maxBuffer:1024*1024,stdio:['ignore','pipe','ignore']}));
 assert(n.schema===3&&n.state==='running'&&n.pid===a.pid&&n.startedAt===a.nativeBirth&&n.executable===exe);
}
