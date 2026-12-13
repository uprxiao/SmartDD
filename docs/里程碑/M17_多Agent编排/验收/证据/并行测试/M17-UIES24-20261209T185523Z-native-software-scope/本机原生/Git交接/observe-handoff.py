from hashlib import sha256
from pathlib import Path
import json
import subprocess

root = Path(__file__).resolve().parent
assert root.parent == Path('/private/tmp') and root.name.startswith('willyou-a027-git-handoff.')
previous = Path('/private/tmp/willyou-a027-codex-exact-permissions.SI0jIFOQ')
observed = json.loads((previous / 'result.json').read_text())
assert observed['appServerExit'] == 0 and observed['reportedVersion'] == 'codex-cli 0.173.0'
assert observed['sentMethods'] == ['command/exec', 'initialize', 'initialized', 'permissionProfile/list']
source, original, projection = (previous / 'fixture' / key for key in ('candidate', 'baseline', 'candidate'))
base, native_commit = observed['approvedBaselineGraph']['head'], observed['after']['candidate']['head']
assert observed['after']['candidate']['parents'] == base
assert observed['after']['candidate']['changes'] == ['behavior.sh', 'marked.txt']
git = Path(observed['actualGitExecutable']).resolve(strict=True)
assert sha256(git.read_bytes()).hexdigest() == observed['actualGitSha256']
home = root / 'home'
scratch = root / 'scratch'
home.mkdir(mode=0o700)
scratch.mkdir(mode=0o700)
env = {
    'PATH': '/usr/bin:/bin', 'HOME': str(home), 'TMPDIR': str(scratch) + '/', 'LANG': 'en_US.UTF-8',
    'GIT_CONFIG_GLOBAL': '/dev/null', 'GIT_CONFIG_NOSYSTEM': '1', 'GIT_ALLOW_PROTOCOL': '',
    'GIT_TERMINAL_PROMPT': '0', 'GIT_OPTIONAL_LOCKS': '0',
}
operations = []

def call(folder, *args, data=None, expected=0):
    cmd = [str(git), '--no-optional-locks', '-c', 'core.hooksPath=/dev/null', '-c', 'protocol.allow=never',
           '-C', str(folder), *args]
    executed = subprocess.run(cmd, input=data, env=env, timeout=12, capture_output=True)
    operations.append({'folder': str(folder), 'arguments': list(args), 'exit': executed.returncode,
                       'stdout': executed.stdout.decode('utf-8', 'replace') if executed.stdout[:4] != b'PACK' else
                           {'packBytes': len(executed.stdout), 'sha256': sha256(executed.stdout).hexdigest()},
                       'stderr': executed.stderr.decode('utf-8', 'replace')})
    assert executed.returncode == expected, (folder, args, executed.returncode)
    return executed.stdout

def value(folder, *args):
    return call(folder, *args).decode().strip()

def digest(path):
    return sha256(path.read_bytes()).hexdigest()

def facts(folder):
    return {
        'head': value(folder, 'rev-parse', 'HEAD'),
        'tree': value(folder, 'rev-parse', 'HEAD^{tree}'),
        'index': value(folder, 'ls-files', '--stage'),
        'status': value(folder, 'status', '--porcelain'),
        'marked': digest(folder / 'marked.txt'),
    }

source_before, original_before = facts(source), facts(original)
assert source_before['head'] == native_commit and source_before['status'] == ''
assert original_before['head'] == base
vault = root / 'registered'
accepted = root / 'isolated-linked'
vault.mkdir(mode=0o700)
call(vault, 'init', '--initial-branch=main')
base_pack = call(original, 'pack-objects', '--stdout',
                 data=(base + '\n' + value(original, 'rev-parse', 'HEAD^{tree}') + '\n' + value(original, 'rev-parse', 'HEAD:marked.txt') + '\n').encode())
call(vault, 'unpack-objects', '--strict', data=base_pack)
call(vault, 'update-ref', 'refs/heads/main', base)
call(vault, 'reset', '--hard', base)
(vault / 'user-untracked.txt').write_text('synthetic original work stays unchanged\n')
vault_before = facts(vault)
untracked_before = digest(vault / 'user-untracked.txt')
call(vault, 'worktree', 'add', '-b', 'authorized-handoff', str(accepted), base)
assert value(accepted, 'rev-parse', '--path-format=absolute', '--git-common-dir') == str(vault / '.git')
call(vault, 'cat-file', '-e', native_commit + '^{commit}', expected=128)
candidate_pack = call(projection, 'pack-objects', '--stdout', '--revs',
                      data=(native_commit + '\n^' + base + '\n').encode())
call(vault, 'unpack-objects', '--strict', data=candidate_pack)
assert value(vault, 'show', '-s', '--format=%P', native_commit) == base
assert value(vault, 'diff-tree', '--no-commit-id', '--name-only', '-r', base, native_commit).splitlines() == ['behavior.sh', 'marked.txt']
assert call(vault, 'cat-file', 'commit', native_commit) == call(source, 'cat-file', 'commit', native_commit)
assert value(accepted, 'rev-parse', 'HEAD') == base
# The host represents the existing approved native commit in its own
# disposable linked checkout. It does not synthesize another commit.
call(accepted, 'reset', '--hard', native_commit)
linked = facts(accepted)
assert linked == source_before
assert facts(vault) == vault_before and digest(vault / 'user-untracked.txt') == untracked_before
assert facts(source) == source_before and facts(original) == original_before
unknown_blob = observed['approvedBaselineGraph']['originalUnapprovedBlob']
call(vault, 'cat-file', '-e', unknown_blob, expected=1)
result = {
    'nativeCommit': native_commit, 'requiredParent': base, 'linkedCheckout': linked,
    'registeredOriginalUnchanged': True, 'nativeProjectionUnchanged': True, 'underlyingOriginalUnchanged': True,
    'registeredGitCommon': value(accepted, 'rev-parse', '--path-format=absolute', '--git-common-dir'),
    'onlyApprovedGitChanges': ['behavior.sh', 'marked.txt'], 'unapprovedBlobAbsent': unknown_blob,
    'hostDidNotCommit': all(not item['arguments'] or item['arguments'][0] != 'commit' for item in operations),
    'nativeObjectWithoutSubstitution': True,
    'usedProvider': False,
}
(root / 'operations.json').write_text(json.dumps(operations, indent=2) + '\n')
(root / 'result.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps(result, indent=2))
