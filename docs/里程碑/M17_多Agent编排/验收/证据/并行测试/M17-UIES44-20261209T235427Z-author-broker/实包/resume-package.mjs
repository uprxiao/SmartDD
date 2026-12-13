import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import { root, packagedApp, run, runBin } from './build-source/scripts/release/common.mjs';

assert.equal(createHash('sha256').update(readFileSync(join(root,'out/main/index.js'))).digest('hex'),
  'b4157fb609cea51da4337366c12a74712401e3bfcc17d43cf98eafcbe6fd7cb9');
assert.equal(process.platform,'darwin');
assert.equal(process.arch,'arm64');
const output = join(root,'../package');
const env = { ...process.env, SMARTDD_SIGN: '0', CSC_IDENTITY_AUTO_DISCOVERY: 'false' };
for (const key of Object.keys(env)) if (/^(CSC_|WIN_CSC_|APPLE_)/.test(key)) delete env[key];
env.CSC_IDENTITY_AUTO_DISCOVERY = 'false';
runBin('electron-builder','electron-builder',[
  '--mac','--dir','--arm64','--publish','never','--config','electron-builder.config.cjs',
  `--config.directories.output=${output}`,
  `--config.electronDist=${join(root,'node_modules','electron','dist')}`,
],{env});
const app=packagedApp(output,'mac','arm64');
const version=JSON.parse(readFileSync(join(root,'package.json'),'utf8')).version;
run(app.executable,[join(root,'scripts/release/native-smoke.cjs'),app.resources,version,'arm64'],
  {env:{...env,ELECTRON_RUN_AS_NODE:'1'},timeout:30000});
