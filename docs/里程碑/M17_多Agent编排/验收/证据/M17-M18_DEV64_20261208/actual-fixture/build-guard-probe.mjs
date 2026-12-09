import {builtinModules} from 'node:module';import {join} from 'node:path';import {pathToFileURL} from 'node:url';import {realpathSync} from 'node:fs';
const dir=realpathSync(process.argv[2]),frozen=realpathSync(join(dir,'../DEV64-source'));
const {build}=await import(pathToFileURL(join(frozen,'node_modules/vite/dist/node/index.js')).href);
await build({configFile:false,publicDir:false,logLevel:'error',ssr:{noExternal:true},build:{ssr:join(dir,'guard-probe.ts'),target:'node22',outDir:join(dir,'probe-build'),emptyOutDir:false,minify:false,rollupOptions:{external:id=>id==='better-sqlite3'||id.startsWith('node:')||builtinModules.includes(id),output:{format:'cjs',entryFileNames:'guard-probe.cjs',inlineDynamicImports:true}}}});
