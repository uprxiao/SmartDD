import {build} from 'vite';
import {resolve,dirname} from 'node:path';
import {existsSync} from 'node:fs';
const here=process.cwd(),assetPrefix='\0owned-actual-asset-path:';
await build({
 root:here,configFile:false,
 resolve:{alias:{'@root':here,'@shared':resolve(here,'src/shared')}},
 plugins:[{name:'a017-existing-file-asset',enforce:'pre',resolveId(id,importer){if(id.endsWith('?asset')&&importer){const p=resolve(dirname(importer),id.slice(0,-6));if(!existsSync(p))throw Error('Original icon asset missing');return assetPrefix+p;}},load(id){if(id.startsWith(assetPrefix))return 'export default '+JSON.stringify(id.slice(assetPrefix.length));}}],
 build:{ssr:resolve(here,'src/main/app/a017-native-private.ts'),target:'node22',outDir:resolve(here,'a017-native-app/main'),emptyOutDir:false,minify:false,sourcemap:false,rollupOptions:{output:{format:'cjs',entryFileNames:'index.cjs'}}},
 ssr:{external:['better-sqlite3','electron']}
});
