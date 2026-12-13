import {createRequire} from 'node:module';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const source=process.cwd();
const loader=createRequire(join(source,'package.json'));
const {resolveConfig}=await import(pathToFileURL(loader.resolve('electron-vite')).href);
const {build}=await import(pathToFileURL(loader.resolve('vite')).href);
process.env.NODE_ENV_ELECTRON_VITE='production';
const {config}=await resolveConfig({configFile:join(source,'electron.vite.config.ts'),build:{outDir:join(source,'out')}},'build','production');
assert(config?.main && config.main.build.outDir===join(source,'out/main'));
assert.equal(config.main.plugins.filter(plugin=>plugin?.name==='smartdd-native-bridges').length,1);
await build({...config.main,plugins:config.main.plugins.filter(plugin=>plugin?.name!=='smartdd-native-bridges')});
