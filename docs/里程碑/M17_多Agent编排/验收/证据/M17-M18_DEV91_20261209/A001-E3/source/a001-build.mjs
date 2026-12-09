import { build } from 'vite'; import { resolve } from 'node:path';
const here=process.cwd();
await build({root:here,configFile:false,resolve:{alias:{'@root':here,'@shared':resolve(here,'src/shared')}},build:{ssr:resolve(here,'src/main/core/bots/a001-private-fixture.ts'),target:'node22',outDir:resolve(here,'a001-bundle'),emptyOutDir:false,minify:false,sourcemap:false,rollupOptions:{output:{format:'es',entryFileNames:'worker.mjs'}}},ssr:{external:['better-sqlite3','electron']}});
