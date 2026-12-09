import {build} from 'vite';
import {resolve,join} from 'node:path';
import {realpath,readFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const [entry,name] = process.argv.slice(2);
const repo='/Users/liubu/hx/4.uprxiao/SmartDD', own=await realpath('/tmp/d15-stability');
await mkdir(join(own,'build'),{recursive:true});
await build({configFile:false,root:repo,publicDir:false,cacheDir:join(own,'cache'),logLevel:'warn',ssr:{noExternal:true},resolve:{alias:{'@root':repo,'@shared':join(repo,'src/shared'),'@main':join(repo,'src/main'),'@renderer':join(repo,'src/renderer')}},build:{ssr:join(own,entry),target:'node22',outDir:join(own,'build'),emptyOutDir:false,rollupOptions:{external:['electron','ws','better-sqlite3','node-pty','@parcel/watcher'],output:{format:'cjs',entryFileNames:name,inlineDynamicImports:true}}}});
const f=join(own,'build',name);console.log('bundle',f,createHash('sha256').update(await readFile(f)).digest('hex'));
