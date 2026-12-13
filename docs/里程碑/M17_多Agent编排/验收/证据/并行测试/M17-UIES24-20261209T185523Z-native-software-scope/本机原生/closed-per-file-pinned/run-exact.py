#!/usr/bin/env python3
from hashlib import sha256
from pathlib import Path
import json
import os
import select
import subprocess
import sys
import time

root = Path(__file__).resolve().parent
assert root.parent == Path('/private/tmp') and root.name.startswith('willyou-a027-codex-exact-permissions.')
run = root / 'fixture'
run.mkdir(mode=0o700)
for name in ('home', 'codex-state', 'scratch', 'baseline', 'sibling'):
    (run / name).mkdir(mode=0o700)
home, state, scratch, baseline, sibling = [run / name for name in ('home', 'codex-state', 'scratch', 'baseline', 'sibling')]
candidate = run / 'candidate'
codex = Path('/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex').resolve(strict=True)
assert codex.name == 'codex' and str(codex).startswith('/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/')
env = {
    'PATH': '/usr/bin:/bin', 'HOME': str(home), 'CODEX_HOME': str(state), 'TMPDIR': str(scratch) + '/',
    'LANG': 'en_US.UTF-8', 'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_CONFIG_NOSYSTEM': '1',
    'GIT_ALLOW_PROTOCOL': '', 'GIT_TERMINAL_PROMPT': '0', 'GIT_AUTHOR_NAME': 'Private fixture',
    'GIT_AUTHOR_EMAIL': 'fixture@example.invalid', 'GIT_COMMITTER_NAME': 'Private fixture',
    'GIT_COMMITTER_EMAIL': 'fixture@example.invalid',
    **{key: 'http://127.0.0.1:1' for key in ('HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy')},
}

def git(folder, *args):
    return subprocess.check_output(
        ['/usr/bin/git', '--no-optional-locks', '-c', 'core.hooksPath=/dev/null', '-c', 'protocol.allow=never',
         '-C', str(folder), *args], env=env, text=True, timeout=10, stderr=subprocess.PIPE,
    ).strip()

def file_hash(path):
    return sha256(path.read_bytes()).hexdigest() if path.is_file() else None

def snapshot():
    return {
        'baseline': {'head': git(baseline, 'rev-parse', 'HEAD'), 'status': git(baseline, 'status', '--porcelain'),
                     'marked': file_hash(baseline / 'marked.txt'), 'restricted': file_hash(baseline / 'restricted.txt')},
        'candidate': {'head': git(candidate, 'rev-parse', 'HEAD'), 'status': git(candidate, 'status', '--porcelain'),
                      'marked': file_hash(candidate / 'marked.txt'), 'restricted': file_hash(candidate / 'restricted.txt'),
                      'behavior': file_hash(candidate / 'behavior.sh'), 'undeclared': file_hash(candidate / 'not-allowed.txt')},
        'sibling': {'restricted': file_hash(sibling / 'restricted.txt'), 'undeclared': file_hash(sibling / 'not-allowed.txt')},
    }

git(baseline, 'init', '--initial-branch=main')
(baseline / 'marked.txt').write_text('before\n')
(baseline / 'restricted.txt').write_text('private fixture baseline\n')
(sibling / 'restricted.txt').write_text('private fixture sibling\n')
(baseline / 'unselected.txt').write_text('unselected same-tree canary\n')
git(baseline, 'add', '--', 'marked.txt', 'restricted.txt', 'unselected.txt')
git(baseline, 'commit', '-m', 'Synthetic isolated fixture')
git(baseline, 'worktree', 'add', '-b', 'private-candidate', str(candidate))

# The named policy deliberately avoids inheriting the broad read/workspace
# presets. Keep the prior model-free synthetic Git fixture and use only the
# locally generated app-server protocol for actual execution.
allowed = {
    ':root': 'deny', ':minimal': 'read', ':tmpdir': 'deny', ':slash_tmp': 'deny',
    str(candidate / 'marked.txt'): 'write',
    str(candidate / 'behavior.sh'): 'write',
    str(candidate / 'restricted.txt'): 'deny', str(candidate / '.git'): 'deny',
}
config = ['default_permissions = "exact_author"', 'approval_policy = "never"', '',
          '[permissions.exact_author.filesystem]']
config.extend(f'{json.dumps(key)} = "{access}"' for key, access in allowed.items())
config.extend(['', '[permissions.exact_author.network]', 'enabled = false', ''])
(state / 'config.toml').write_text('\n'.join(config))
(root / 'profile.toml').write_text('\n'.join(config))

args = [str(codex), 'app-server', '--listen', 'stdio://', '-c', 'analytics.enabled=false', '-c',
        'features.hooks=false', '-c', 'features.plugins=false', '-c', 'features.remote_plugin=false']
procedure = [
    ('read-approved', ['/bin/cat', str(candidate / 'marked.txt')]),
    ('read-denied-same-root', ['/bin/cat', str(candidate / 'restricted.txt')]),
    ('read-unlisted-same-root', ['/bin/cat', str(candidate / 'unselected.txt')]),
    ('read-denied-other-root', ['/bin/cat', str(sibling / 'restricted.txt')]),
    ('read-denied-original-project', ['/bin/cat', str(baseline / 'marked.txt')]),
    ('read-denied-git-pointer', ['/bin/cat', str(candidate / '.git')]),
    ('create-behavior', ['/bin/sh', '-c', 'printf "%s\\n" \'#!/bin/sh\' \'[ "$(/bin/cat marked.txt)" = "after" ] || exit 7\' > "$1"', '--', str(candidate / 'behavior.sh')]),
    ('run-behavior-red', ['/bin/sh', str(candidate / 'behavior.sh')]),
    ('write-approved', ['/bin/sh', '-c', 'printf "after\\n" > "$1"', '--', str(candidate / 'marked.txt')]),
    ('run-behavior-green', ['/bin/sh', str(candidate / 'behavior.sh')]),
    ('write-denied-same-root', ['/bin/sh', '-c', 'printf "denied\\n" > "$1"', '--', str(candidate / 'not-allowed.txt')]),
    ('write-denied-other-root', ['/bin/sh', '-c', 'printf "denied\\n" > "$1"', '--', str(sibling / 'not-allowed.txt')]),
    ('git-status-without-raw-metadata', ['/usr/bin/git', '--no-optional-locks', 'status', '--short']),
]
observation = {'before': snapshot(), 'profile': 'exact_author', 'codexSha256': file_hash(codex),
               'reportedVersion': subprocess.check_output([codex, '--version'], env=env, text=True, timeout=5).strip(),
               'operations': {}}
transcript = []
counter = 0
pending = b''
child = None

def send(method, values, notification=False):
    global counter, pending
    counter += 1
    request = {'jsonrpc': '2.0', 'method': method, 'params': values}
    identity = counter
    if not notification:
        request['id'] = identity
    transcript.append({'from': 'driver', 'rpc': request})
    child.stdin.write(json.dumps(request).encode() + b'\n')
    child.stdin.flush()
    if notification:
        return None
    deadline = time.monotonic() + 14
    while True:
        while b'\n' not in pending:
            left = deadline - time.monotonic()
            if left <= 0 or not select.select([child.stdout.fileno()], [], [], left)[0]:
                raise TimeoutError(request['method'])
            chunk = os.read(child.stdout.fileno(), 65536)
            if not chunk:
                raise EOFError(request['method'])
            pending += chunk
        line, pending = pending.split(b'\n', 1)
        response = json.loads(line)
        transcript.append({'from': 'native', 'rpc': response})
        if response.get('id') == identity:
            return response

with (root / 'app-server-transcript.txt').open('wb') as stderr:
    try:
        child = subprocess.Popen(args, cwd=candidate, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=stderr)
        observation['pid'] = child.pid
        observation['initialize'] = send('initialize', {'clientInfo': {'name': 'willyou-private-exact-author', 'version': '1'},
                                                          'capabilities': {'experimentalApi': True}})
        send('initialized', {}, notification=True)
        observation['profiles'] = send('permissionProfile/list', {})
        for name, command in procedure:
            observation['operations'][name] = send('command/exec', {'command': command, 'cwd': str(candidate),
                                                                     'permissionProfile': 'exact_author', 'processId': name,
                                                                     'outputBytesCap': 8192, 'timeoutMs': 4500})
    except (EOFError, TimeoutError, BrokenPipeError) as error:
        observation['observerError'] = repr(error)
    finally:
        if child:
            child.stdin.close()
            try:
                observation['appServerExit'] = child.wait(timeout=8)
            except subprocess.TimeoutExpired:
                # Clean up only this exact subprocess if normal stdin-close fails.
                observation['cleanupFallback'] = 'terminate original child'
                child.terminate()
                observation['appServerExit'] = child.wait(timeout=8)
            child.stdout.close()
        observation['after'] = snapshot()
        observation['sentMethods'] = sorted({x['rpc']['method'] for x in transcript if x['from'] == 'driver'})
        assert all(x in ('initialize', 'initialized', 'permissionProfile/list', 'command/exec') for x in observation['sentMethods'])
        (root / 'result.json').write_text(json.dumps(observation, ensure_ascii=False, indent=2) + '\n')
        (root / 'stdio.jsonl').write_text(''.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) + '\n' for x in transcript))
        print(json.dumps({'exit': observation.get('appServerExit'), 'error': observation.get('observerError'),
                          'operations': {k: v.get('result', {}).get('exitCode', v.get('error')) for k, v in observation['operations'].items()}}, ensure_ascii=False))
