const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const destination = process.argv[2];
const source = '/Users/hx/.local/share/uv/python/cpython-3.13.12-macos-aarch64-none';
const target = path.join(destination, 'relocated-runtime');
const output = path.join(destination, 'evidence');
const digest = content => crypto.createHash('sha256').update(content).digest('hex');
const omitted = 'lib/python3.13/site-packages';
function walk(root, relative = '', result = []) {
  for (const name of fs.readdirSync(path.join(root, relative)).sort()) {
    const next = path.posix.join(relative, name);
    if (next === omitted) continue;
    const absolute = path.join(root, next);
    const stat = fs.lstatSync(absolute);
    const mode = (stat.mode & 0o7777).toString(8);
    if (stat.isDirectory()) {
      result.push({path:next,type:'directory',mode});
      walk(root, next, result);
    } else if (stat.isSymbolicLink()) {
      const link = fs.readlinkSync(absolute);
      let resolved = null;
      try { resolved = fs.realpathSync(absolute); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      const insideTree = !!resolved && resolved.startsWith(root + '/');
      result.push({path:next,type:'symlink',mode,target:link,insideTree});
    } else if (stat.isFile()) {
      result.push({path:next,type:'file',mode,size:stat.size,sha256:digest(fs.readFileSync(absolute))});
    } else {
      throw new Error('Unrecognized file type: ' + absolute);
    }
  }
  return result;
}
const a = walk(source);
const b = walk(target);
const left = JSON.stringify(a,null,2)+'\n';
const right = JSON.stringify(b,null,2)+'\n';
fs.writeFileSync(path.join(output,'source-runtime-manifest.json'),left);
fs.writeFileSync(path.join(output,'private-runtime-manifest.json'),right);
const files = b.filter(entry => entry.type === 'file');
const links = b.filter(entry => entry.type === 'symlink');
const summary = {
  source, target, excluded:[omitted], matchingModePathAndBytes:left===right, sha256:digest(right),
  entries: b.length, regularFiles:files.length, regularBytes:files.reduce((size,file)=> size+file.size,0),
  pycFiles:files.filter(file=>file.path.endsWith('.pyc')).length, symlinks:links.length,
  outsideTreeOrBrokenSymlinks:links.filter(entry=>!entry.insideTree),
};
fs.writeFileSync(path.join(output,'runtime-manifest-summary.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify(summary,null,2));
if (!summary.matchingModePathAndBytes || summary.outsideTreeOrBrokenSymlinks.length) process.exitCode=1;
