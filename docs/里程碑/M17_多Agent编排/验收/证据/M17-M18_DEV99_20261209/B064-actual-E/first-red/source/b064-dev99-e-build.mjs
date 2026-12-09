import {build} from 'vite';import {resolve} from 'node:path';
const here=process.cwd();
await build({root:here,configFile:false,cacheDir:resolve(here,'../seed-cache'),resolve:{alias:{'@root':here,'@shared':resolve(here,'src/shared')}},build:{ssr:resolve(here,'src/main/core/bots/b064-dev99-e-private-fixture.ts'),target:'node22',outDir:resolve(here,'b064-dev99-e-bundle'),emptyOutDir:false,minify:false,sourcemap:false,rollupOptions:{output:{format:'es',entryFileNames:'worker.mjs'}}},ssr:{external:['better-sqlite3','electron']}});
