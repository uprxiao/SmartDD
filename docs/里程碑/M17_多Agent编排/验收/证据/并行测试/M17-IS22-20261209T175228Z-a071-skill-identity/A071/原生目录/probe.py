from pathlib import Path
import hashlib
import json
import os
import re
import select
import shutil
import subprocess
import time

root = Path(__file__).resolve().parent
assert root.parent == Path('/private/tmp') and re.fullmatch(r'willyou-a071-native\.[a-zA-Z0-9]+', root.name)
assert root.stat().st_mode & 0o077 == 0
source = Path('/private/tmp/willyou-a078-plan-shape-eNQAiR8h/build-source')
cli = Path('/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex')
node = '/opt/homebrew/bin/node'
home, state, tmp = (root / n for n in ('home', 'state', 'tmp'))
project, other = root / 'project-a', root / 'project-b'
current = root / 'library/current'
stale = root / 'library/stale'
project_skill = root / 'library/project-decoy'
user_skill = root / 'library/user-decoy'
approved = root / 'projection/code-review'
repo_skill = project / '.agents/skills/decoy'
home_skill = home / '.agents/skills/decoy'
disk_dir = root / 'observed'
name = 'willyou-bot-code-review'

def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

for path in [
    home, state, tmp, current, stale, project_skill, user_skill, approved.parent,
    repo_skill.parent, home_skill.parent, other, disk_dir,
]:
    path.mkdir(parents=True, exist_ok=True)
entry = next(e for e in json.loads((source/'resources/bot-methods/manifest.json').read_text())['methods'] if e['key'] == 'code-review')
for filename, digest in entry['files'].items():
    path = source/'resources/bot-methods/code-review'/filename
    assert sha(path) == digest
    shutil.copyfile(path, current/filename)
    shutil.copyfile(path, stale/filename)
(stale/'CHECKS.md').write_bytes((stale/'CHECKS.md').read_bytes() + b'\nA071 stale support.\n')
for directory, marker in [(project_skill, 'project scope'), (user_skill, 'user scope')]:
    (directory/'SKILL.md').write_text(f'---\nname: {name}\ndescription: Synthetic {marker} decoy\n---\nA071 {marker}. No tools or network.\n')
approved.symlink_to(current, target_is_directory=True)
env = {
    'PATH': '/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin',
    'HOME': str(home), 'USERPROFILE': str(home), 'CFFIXED_USER_HOME': str(home),
    'CODEX_HOME': str(state), 'TMPDIR': str(tmp), 'LANG': 'en_US.UTF-8',
    'XDG_CONFIG_HOME': str(root/'xdg-config'), 'XDG_DATA_HOME': str(root/'xdg-data'), 'XDG_CACHE_HOME': str(root/'xdg-cache'),
    'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_CONFIG_NOSYSTEM': '1', 'GIT_TERMINAL_PROMPT': '0',
}
for path in [project, other]:
    subprocess.run(['/usr/bin/git', '-C', path, 'init', '-q', '--initial-branch=main'], env=env, check=True, timeout=8)
trust = 'projects={' + ','.join(json.dumps(str(path)) + '={trust_level="trusted"}' for path in (project, other)) + '}'
sandbox = '(version 1)(allow default)(deny network*)(deny file-read* file-write* (subpath "/Users/hx"))'
restricted = ['/usr/bin/sandbox-exec', '-p', sandbox, str(cli)]
version = subprocess.check_output([*restricted, '--version'], cwd=root, env=env, text=True, timeout=12).strip()
assert version == 'codex-cli 0.173.0'
gate_cmd = [node, str(root/'verify-discovery.mjs'), str(root), str(source)]
version_gate = json.loads(subprocess.check_output([*gate_cmd, 'freeze'], env=env, cwd=root, text=True, timeout=10))
assert version_gate == {'current': True, 'older': False}
log = {
    'version':version, 'executableSha256':sha(cli), 'approvedFiles':entry['files'],
    'approvedPackageDigest':entry['packageDigest'], 'discoveryCodeSha256':sha(source/'src/main/core/agent/codex-skill-discovery.ts'),
    'sandbox':sandbox, 'modelTurnIssued':False, 'calls':[], 'observations':[],
}
result_file = root/'result.json'

def save():
    result_file.write_text(json.dumps(log, ensure_ascii=False, indent=2) + '\n')

stderr = (root/'stderr.txt').open('wb')
child = subprocess.Popen(
    [*restricted, '--disable','apps','--disable','remote_plugin','--disable','multi_agent',
     '--disable','shell_snapshot','--disable','hooks','-c','web_search="disabled"','-c',trust,
     'app-server','--listen','stdio://'],
    cwd=project, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=stderr, start_new_session=True,
)
log['pid'] = child.pid
log['pidBirth'] = subprocess.run(
    ['/bin/ps','-p',str(child.pid),'-o','lstart=,pgid='], capture_output=True, text=True, check=True, timeout=5,
).stdout.strip()
save()
sequence = 0
buffer = b''
allow = {'initialize','initialized','skills/list','skills/extraRoots/set'}

def call(method, params=None, notification=False):
    global sequence, buffer
    assert method in allow
    sequence += 1
    request = {'method':method}
    if not notification:
        request['id'] = sequence
    if params is not None:
        request['params'] = params
    log['calls'].append(request)
    save()
    child.stdin.write((json.dumps(request, separators=(',',':')) + '\n').encode())
    child.stdin.flush()
    if notification:
        return
    deadline = time.monotonic() + 12
    while time.monotonic() < deadline:
        if b'\n' not in buffer:
            ready, _, _ = select.select([child.stdout], [], [], max(0, deadline-time.monotonic()))
            if not ready:
                raise TimeoutError(method)
            data = os.read(child.stdout.fileno(), 65536)
            if not data:
                raise RuntimeError('native process closed before '+method)
            buffer += data
            assert len(buffer) <= 4*1024*1024
            continue
        line, buffer = buffer.split(b'\n', 1)
        item = json.loads(line)
        if item.get('id') == sequence and ('error' in item or 'result' in item):
            if 'error' in item:
                raise RuntimeError(str(item['error'])[:270])
            return item['result']
        if 'id' in item and 'method' in item:
            raise RuntimeError('unexpected interactive request')
    raise TimeoutError(method)

def observe(label, cwd=project, reload=True):
    result = call('skills/list', {'cwds':[str(cwd)],'forceReload':reload})
    assert len(result['data']) == 1 and Path(result['data'][0]['cwd']).resolve() == cwd
    trimmed = dict(result)
    item = dict(result['data'][0])
    item['skills'] = [row for row in item['skills'] if row['name'] == name]
    for row in item['skills']:
        reported = Path(row['path'])
        assert reported.is_relative_to(root)
    trimmed['data'] = [item]
    path = disk_dir/(label+'.json')
    path.write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n')
    evaluated = json.loads(subprocess.check_output(
        [*gate_cmd,'confirm',str(cwd),str(path)], env=env, cwd=root, text=True, timeout=10))
    row = {'label':label,'forceReload':reload,'native':trimmed,'hostGate':evaluated,'fullResponsePath':str(path),
           'fullResponseSha256':sha(path),'approvedPackagePresent':current.is_dir(),
           'approvedSupportSha256':sha(current/'CHECKS.md') if (current/'CHECKS.md').exists() else None}
    log['observations'].append(row)
    save()
    return row

def require_gate(row, expected):
    assert row['hostGate']['exact']['accepted'] == expected, row['label']

try:
    init = call('initialize', {
        'clientInfo':{'name':'willyou-a071-local-native','version':'1.0.0'},
        'capabilities':{'experimentalApi':True},
    })
    log['initKeys'] = sorted(init)
    call('initialized', notification=True)
    call('skills/extraRoots/set', {'extraRoots':[str(approved)]})
    require_gate(observe('01-exact-approval'), True)
    support = (current/'CHECKS.md').read_bytes()
    (current/'CHECKS.md').write_bytes(support + b'\nA071 attachment drift in this private copy only.\n')
    require_gate(observe('02-native-name-still-visible-with-support-drift'), True)
    (current/'CHECKS.md').unlink()
    require_gate(observe('03-native-name-still-visible-without-support'), True)
    (current/'CHECKS.md').write_bytes(support)
    require_gate(observe('04-exact-support-restored'), True)

    original = root/'library/temporarily-absent'
    current.rename(original)
    require_gate(observe('05-possible-cached-path-at-original-absent', reload=False), False)
    require_gate(observe('06-forced-current-list-after-removal'), False)
    original.rename(current)
    require_gate(observe('07-exact-source-restored'), True)

    approved.unlink()
    approved.symlink_to(stale, target_is_directory=True)
    require_gate(observe('08-old-complete-package-at-same-projection'), False)
    approved.unlink()
    approved.symlink_to(current, target_is_directory=True)
    require_gate(observe('09-exact-source-reinstated'), True)

    repo_skill.symlink_to(project_skill, target_is_directory=True)
    home_skill.symlink_to(user_skill, target_is_directory=True)
    call('skills/extraRoots/set', {'extraRoots':[]})
    a = observe('10-project-and-user-same-name')
    b = observe('11-other-project-user-same-name', other)
    require_gate(a, False)
    require_gate(b, False)
    assert any(x['scope']=='repo' for x in a['native']['data'][0]['skills'])
    assert {x['scope'] for x in b['native']['data'][0]['skills']} == {'user'}
    assert not a['hostGate']['restricted']['accepted']
    call('skills/extraRoots/set', {'extraRoots':[str(approved)]})
    c = observe('12-approved-with-two-native-namesakes')
    assert not c['hostGate']['restricted']['accepted']
    repo_skill.unlink()
    home_skill.unlink()
    require_gate(observe('13-approved-only-after-removing-decoys'), True)
    assert {n:sha(current/n) for n in entry['files']} == entry['files']
    assert {n:sha(source/'resources/bot-methods/code-review'/n) for n in entry['files']} == entry['files']
    log['passed'] = True
except BaseException as error:
    log['passed'] = False
    log['error'] = f'{type(error).__name__}: {error}'
finally:
    child.stdin.close()
    try:
        log['normalExit'] = child.wait(timeout=10)
    except subprocess.TimeoutExpired:
        child.terminate()
        log['cleanupExit'] = child.wait(timeout=5)
    stderr.close()
    save()
print(json.dumps({k:log[k] for k in ('passed','error','pid','normalExit') if k in log}, ensure_ascii=False))
raise SystemExit(0 if log['passed'] and log.get('normalExit') == 0 else 1)
