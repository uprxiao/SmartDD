import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, realpathSync } from 'node:fs';
import { userInfo } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { parse as parseToml } from 'smol-toml';

export const codexFileCredentials = 'cli_auth_credentials_store="file"';

const launchVariables = [
  'PATH', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ', 'TERM', 'COLORTERM', 'TMPDIR',
  'HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'all_proxy', 'no_proxy',
];

function loginStamp(home: string, stateRoot: string) {
  const uid = process.getuid?.();
  if (uid === undefined) throw new Error('当前平台无法核对私有登录目录的所有者');
  const directories = [home, stateRoot].map(path => {
    const stat = lstatSync(path);
    if (!stat.isDirectory() || stat.uid !== uid || (stat.mode & 0o777) !== 0o700 || realpathSync(path) !== path)
      throw new Error('独立 Codex 登录目录身份或权限不可核');
    return [stat.dev, stat.ino];
  });
  const auth = lstatSync(join(stateRoot, 'auth.json'));
  if (!auth.isFile() || auth.nlink !== 1 || auth.uid !== uid || (auth.mode & 0o777) !== 0o600 || auth.size === 0)
    throw new Error('独立 Codex 登录文件身份或权限不可核');
  const configPath = join(stateRoot, 'config.toml');
  const fd = openSync(configPath, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 4096 || stat.nlink !== 1 || stat.uid !== uid || (stat.mode & 0o022))
      throw new Error('独立 Codex 登录配置身份或权限不可核');
    const bytes=Buffer.alloc(4097),length=readSync(fd,bytes);
    if(length!==stat.size)throw new Error('独立 Codex 登录配置已变化');
    const settings = parseToml(bytes.toString('utf8',0,length));
    const current = lstatSync(configPath);
    if (Object.keys(settings).length !== 1 || settings.cli_auth_credentials_store !== 'file' ||
        current.dev !== stat.dev || current.ino !== stat.ino || current.mtimeMs !== stat.mtimeMs || current.ctimeMs !== stat.ctimeMs)
      throw new Error('独立 Codex 登录需要明确的文件存储配置');
    return JSON.stringify([directories, auth.dev, auth.ino, auth.size, auth.mtimeMs, auth.ctimeMs, stat.dev, stat.ino, stat.mtimeMs, stat.ctimeMs]);
  } finally { closeSync(fd); }
}

/** Validates only metadata of the private credential file. Codex owns its contents. */
export function scopedCodexLogin(home: string, base: Record<string, string>) {
  const stateRoot = base.CODEX_HOME || join(home, '.codex');
  if (!isAbsolute(home) || base.HOME !== home || !base.PATH || dirname(stateRoot) !== home || stateRoot === home) return null;
  try {
    if (home === realpathSync(userInfo().homedir)) return null;
    const stamp = loginStamp(home, stateRoot);
    const env: Record<string, string> = {
      HOME: home, USERPROFILE: home, CFFIXED_USER_HOME: home, CODEX_HOME: stateRoot,
      XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local', 'share'),
      XDG_STATE_HOME: join(home, '.local', 'state'), XDG_CACHE_HOME: join(home, '.cache'),
    };
    for (const name of launchVariables) if (base[name] !== undefined) env[name] = base[name];
    return { stateRoot, env, assertCurrent() {
      if (loginStamp(home, stateRoot) !== stamp) throw new Error('独立 Codex 登录或配置已变化，请重新检测');
    } };
  } catch { return null; }
}
