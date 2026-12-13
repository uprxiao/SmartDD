import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync, realpathSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const root = '/private/tmp/willyou-a027-git-source.7wgseCP4';
const prior = '/private/tmp/willyou-a070-provider-diagnostic.BRAR1k2f';
const source = join(root, 'source');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fileHash = file => hash(readFileSync(file));
const previous = read(join(prior, 'package-verification.json'));
assert.equal(readFileSync(join(root,'package-exit.txt'),'utf8').trim(), '0');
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
const requiredGuards = [
  "原登记 Git 源目录或物理身份已变化",
  "原登记 Git 源目录没有正式受理证明",
  "原登记 Git 源目录仅可用于获准的独立写入工作副本",
  "受管软件工作副本使用独立核证的验证环境",
];
for (const guard of requiredGuards) assert(compiled.includes(guard), guard);
assert.equal(hash(main),fileHash(join(source,'out/main/index.js')));
const tests = readFileSync(join(root,'package-transcript.txt'),'utf8').split('\n')
  .findLast(line => line.startsWith('{"version":') && line.includes('"sqlite":'));
assert(tests);
const smoke = JSON.parse(tests);
assert(['sqlite','pty','voiceBridge','fileBroker','officeRenderer','fileWatcher'].every(test => smoke[test] === 'passed'));
const native = Object.fromEntries(Object.keys(previous.native).map(name => [name,fileHash(join(resources,name))]));
const nativeChanged = Object.keys(native).filter(name => native[name] !== previous.native[name]);
assert(nativeChanged.every(name => name === 'agent-browser/arm64/agent-browser'));
const fixed = ["src/main/core/agent/managed-work-boundary.ts", "src/main/core/agent/git-workspaces.ts", "src/main/core/agent/delegation-service.ts", "src/main/core/agent/delegation-service.test.ts", "src/main/core/bots/m14-git-input-authority.ts", "src/main/core/bots/plan-service.ts", "src/main/core/bots/plan-service.test.ts"];
const details = {
  commit:previous.commit, previousAsar:previous.asarSha256, asarSha256:fileHash(archive), mainSha256:hash(main),
  appPath:app, compiledFiles:after.size, changedCompiled, native, nativeChanged, smoke,
  approvedSourceChecks:requiredGuards,
  sourceFiles:Object.fromEntries(fixed.map(name=>[name,fileHash(join(source,name))])),
};
writeFileSync(join(root,'package-verification.json'),JSON.stringify(details,null,2)+'\n');
console.log(JSON.stringify({asarSha256:details.asarSha256,changedCompiled,nativeChanged,smoke}));
