import { build } from 'vite'; import { resolve } from 'node:path';
const here=process.cwd();
for (const [src,name] of [['src/main/core/bots/a052-private-manual-terminal.ts','worker'],['src/main/core/bots/a052-pty-module-preflight.ts','preflight']]) {
 await build({root:here,configFile:false,resolve:{alias:{'@root':here,'@shared':resolve(here,'src/shared')}},build:{ssr:resolve(here,src),target:'node22',outDir:resolve(here,'a052-bundle'),emptyOutDir:false,minify:false,sourcemap:false,rollupOptions:{output:{format:'es',entryFileNames:name+'.mjs'}}},ssr:{external:['better-sqlite3','electron','node-pty'],noExternal:['@xterm/xterm']}});
}
