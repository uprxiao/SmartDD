import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {compileFunction} from 'node:vm';

const root = '/private/tmp/willyou-a070-provider-diagnostic.BRAR1k2f';
const prior = '/private/tmp/willyou-a071-diagnostic.MFn52wP1';
const source = join(root, 'build-source');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fileHash = file => hash(readFileSync(file));
const previous = read(join(prior, 'package-verification.json'));
assert.equal(readFileSync(join(root,'package.exit'),'utf8').trim(), '0');
const app = realpathSync(join(root, 'package/mac-arm64/WillYou.app'));
const resources = join(app, 'Contents/Resources');
const archive = join(resources, 'app.asar');
const priorArchive = join(prior, 'package/mac-arm64/WillYou.app/Contents/Resources/app.asar');
assert.equal(fileHash(priorArchive), previous.asarSha256);
assert.notEqual(fileHash(archive), previous.asarSha256);
const asar = createRequire(join(source, 'package.json'))(join(source, 'node_modules/.pnpm/@electron+asar@3.4.1/node_modules/@electron/asar'));
const manifest = file => new Map(asar.listPackage(file)
  .map(name => name.replace(/^\//, '')).filter(name => /^out\/(main|preload|renderer)\/.+\.[a-z0-9]+$/.test(name))
  .map(name => [name,hash(asar.extractFile(file, name))]));
const before = manifest(priorArchive), after = manifest(archive);
const changedCompiled = [...new Set([...before.keys(),...after.keys()])].filter(name => before.get(name) !== after.get(name)).sort();
assert.deepEqual(changedCompiled,['out/main/index.js']);
const main = asar.extractFile(archive, 'out/main/index.js');
const compiled = main.toString('utf8');
const priorCompiled = asar.extractFile(priorArchive, 'out/main/index.js').toString('utf8');
function resultProjection(bundle) {
  const opening = 'if (e.type === "native" && e.payload?.type === "result" && e.payload.is_error && e.payload.subtype !== "error_during_execution") {';
  const start = bundle.indexOf(opening);
  assert(start >= 0 && bundle.indexOf(opening, start + opening.length) < 0);
  const end = bundle.indexOf('\n    }\n    return [];\n  }\n  codex(e) {', start);
  assert(end > start);
  const extracted = bundle.slice(start, end + '\n    }'.length);
  const formatter = /message:\s*([$\w]+)\(/.exec(extracted)[1];
  const definition = bundle.split('\n').find(line => line.startsWith(`const ${formatter} = `));
  assert(definition);
  return compileFunction(definition + '\n' + extracted + '\nreturn [];', ['e']);
}
const providerMessage = 'API Error: 400 ValidationException: Malformed input request';
const failure = {type:'native',payload:{type:'result',is_error:true,subtype:'success',uuid:'r',result:providerMessage}};
const success = {type:'native',payload:{type:'result',is_error:false,subtype:'success',uuid:'ok',result:'完成'}};
const priorProjection = resultProjection(priorCompiled);
const currentProjection = resultProjection(compiled);
const beforeFailure = priorProjection.call({}, failure);
const afterFailure = currentProjection.call({}, failure);
assert.equal(beforeFailure[0].payload.code, 'success');
assert.deepEqual(afterFailure, [{key:'error:r',type:'error',payload:{code:'unknown',message:providerMessage},terminal:'failed'}]);
assert.deepEqual(currentProjection.call({},success),[]);
assert.equal(hash(main),fileHash(join(source,'out/main/index.js')));
const tests = readFileSync(join(root,'package-transcript.txt'),'utf8').split('\n')
  .findLast(line => line.startsWith('{"version":') && line.includes('"sqlite":'));
assert(tests);
const smoke = JSON.parse(tests);
assert(['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].every(test => smoke[test] === 'passed'));
const native = Object.fromEntries(Object.keys(previous.native).map(name => [name,fileHash(join(resources,name))]));
const nativeChanged = Object.keys(native).filter(name => native[name] !== previous.native[name]);
assert(nativeChanged.every(name => name === 'agent-browser/arm64/agent-browser'));
const fixed = ['src/main/core/agent/timeline.ts','src/main/core/agent/timeline.test.ts'];
const details = {
  commit:previous.commit, previousAsar:previous.asarSha256, asarSha256:fileHash(archive), mainSha256:hash(main),
  appPath:app, compiledFiles:after.size, changedCompiled, native, nativeChanged, smoke,
  packagedProjection: {prior:beforeFailure,current:afterFailure,successfulVariantQuiet:true},
  sourceFiles:Object.fromEntries(fixed.map(name=>[name,fileHash(join(source,name))])),
};
writeFileSync(join(root,'package-verification.json'),JSON.stringify(details,null,2)+'\n');
console.log(JSON.stringify({asarSha256:details.asarSha256,changedCompiled,nativeChanged,smoke}));
