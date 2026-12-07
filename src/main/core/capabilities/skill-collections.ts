import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type { SkillCollectionMember } from '@shared/managed-capabilities';
import type { Runner } from '@shared/types';

const identity = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function fingerprint(root: string): string | null {
  let count = 0, bytes = 0;
  const files: [string, string][] = [];
  function visit(path: string) {
    if (++count > 256) throw new Error('limit');
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) throw new Error('link');
    if (stat.isDirectory()) for (const name of readdirSync(path).sort()) visit(join(path, name));
    else if (stat.isFile()) {
      bytes += stat.size;
      if (bytes > 5 * 1024 * 1024 || stat.size > 1024 * 1024) throw new Error('limit');
      files.push([relative(root, path), createHash('sha256').update(readFileSync(path)).digest('hex')]);
    } else throw new Error('unsupported');
  }
  try { visit(root); return identity(files); } catch { return null; }
}

export function skillCollection(path: string, runner: Runner, projectRoot: string | null): SkillCollectionMember | null {
  if (basename(path) !== 'SKILL.md') return null;
  let physical: string; try { physical=realpathSync(path); } catch { return null; }
  let dir = dirname(resolve(physical));
  for (let level = 0; level < 5 && dir !== dirname(dir); level++, dir = dirname(dir)) {
    if (basename(dir) !== 'skills') continue;
    const root = dirname(dir);
    for (const manifest of ['.claude-plugin/plugin.json', '.codex-plugin/plugin.json', '.cursor-plugin/plugin.json', 'plugin.json']) {
      try {
        const file=join(root,manifest), stat=lstatSync(file);
        if (!stat.isFile() || stat.size > 128 * 1024) continue;
        const value=JSON.parse(readFileSync(file,'utf8'));
        if (typeof value?.name !== 'string' || !/^[\w.-]{1,100}$/.test(value.name)) continue;
        const canonical=realpathSync(root);
        const version=typeof value.version==='string'||typeof value.version==='number'?String(value.version).slice(0,80):null;
        return { groupId:identity([value.name,projectRoot]), sourceId:identity([canonical,runner,projectRoot]), name:value.name,version,root:canonical,fingerprint:fingerprint(dirname(physical)) };
      } catch { /* Another supported manifest may exist. */ }
    }
  }
  return null;
}
