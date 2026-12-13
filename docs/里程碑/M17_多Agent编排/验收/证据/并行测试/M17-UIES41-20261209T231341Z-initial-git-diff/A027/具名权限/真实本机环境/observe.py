import hashlib
import json
import os
from pathlib import Path
import select
import subprocess
import time

root = Path(__file__).resolve().parent
assert root.parent.parent == Path('/private/tmp')
for part in ("local-home", "codex-settings", "tmp", "candidate"):
    (root / part).mkdir(mode=0o700)
candidate = root / "candidate"
binary = Path('/private/tmp/willyou-m17-full-cd4lle9o/toolchain/codex-0.173.0/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex')
def digest(path):
    with path.open('rb') as handle:
        return hashlib.file_digest(handle, 'sha256').hexdigest()
assert digest(binary) == 'c1b28ffe0db1902e6b4e0c8c7df8c028cd0f4509e248ed13e0008bd3923df6f2'
env = { 'PATH': '/usr/bin:/bin', 'LANG': 'en_US.UTF-8',
    'HOME': str(root / 'local-home'), 'CODEX_HOME': str(root / 'codex-settings'), 'TMPDIR': str(root / 'tmp') + '/',
    'HTTP_PROXY': 'http://127.0.0.1:1', 'HTTPS_PROXY': 'http://127.0.0.1:1', 'ALL_PROXY': 'http://127.0.0.1:1' }
permission_config = root / 'codex-settings/config.toml'
permission_config.write_text(f"""default_permissions = "fixture_read"
approval_policy = "never"

[permissions.fixture_read.filesystem]
":root" = "none"
"{candidate}" = "read"

[permissions.fixture_read.network]
enabled = false

[permissions.fixture_selected.filesystem]
":root" = "none"
"{candidate}" = "read"

[permissions.fixture_selected.network]
enabled = false
""")
before = sorted(p.name for p in candidate.iterdir())
version = subprocess.run([binary, '--version'], env=env, cwd=candidate, text=True, capture_output=True, check=True, timeout=5).stdout.strip()
assert version == 'codex-cli 0.173.0', version
requests = []
replies = []
seq = 0
buffer = bytearray()
with (root / 'server-stderr.txt').open('wb') as err:
    proc = subprocess.Popen([binary, 'app-server', '--listen', 'stdio://', '-c', 'analytics.enabled=false',
        '-c', 'features.apps=false', '-c', 'features.hooks=false', '-c', 'features.plugins=false', '-c', 'features.remote_plugin=false'],
        cwd=candidate, env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=err)

    def send(method, params=None, notify=False):
        global seq
        seq += 1
        msg = { 'method': method }
        if params is not None:
            msg['params'] = params
        if not notify:
            msg['id'] = seq
        requests.append(msg)
        proc.stdin.write((json.dumps(msg) + '\n').encode())
        proc.stdin.flush()
        if notify:
            return None
        deadline = time.monotonic() + 8
        while True:
            while b'\n' not in buffer:
                left = deadline - time.monotonic()
                if left <= 0 or not select.select([proc.stdout], [], [], left)[0]:
                    raise TimeoutError(method)
                block = os.read(proc.stdout.fileno(), 65536)
                if not block:
                    raise EOFError(method)
                buffer.extend(block)
            idx = buffer.index(b'\n')
            line = bytes(buffer[:idx])
            del buffer[:idx+1]
            reply = json.loads(line)
            replies.append(reply)
            if reply.get('id') == seq:
                return reply

    error = None
    report = {}
    try:
        send('initialize', {'clientInfo':{'name':'willyou_permission_observation','title':'Synthetic local permission check','version':'1.0.0'},'capabilities':{'experimentalApi':True}})
        send('initialized', notify=True)
        config = send('config/read', {'cwd':str(candidate),'includeLayers':True})
        profiles = send('permissionProfile/list', {'cwd':str(candidate)})
        selected = send('thread/start', {'cwd':str(candidate),'permissions':'fixture_selected','approvalPolicy':'never'})
        explicit_base = send('thread/start', {'cwd':str(candidate),'permissions':'fixture_read','approvalPolicy':'never'})
        invalid = send('thread/start', {'cwd':str(candidate),'permissions':'fixture_missing','approvalPolicy':'never'})
        original = selected.get('result', {}).get('thread', {}).get('id')
        resumed = send('thread/resume', {'threadId':original,'cwd':str(candidate),'permissions':'fixture_selected','approvalPolicy':'never','excludeTurns':True}) if original else None
        def applied(reply):
            d = (reply or {}).get('result', {})
            return {'profile':d.get('activePermissionProfile'),'approval':d.get('approvalPolicy'),
                'cwdMatches':d.get('cwd')==str(candidate),'threadId':d.get('thread',{}).get('id'),
                'legacySandboxType':d.get('sandbox',{}).get('type')}
        cfg = config['result']
        raw_scope = cfg.get('config',{})
        layers = cfg.get('layers') or []
        report = {'version':version,'executableDigest':digest(binary),'configDigest':digest(permission_config),
            'pid':proc.pid,'candidateUnchanged':before==sorted(p.name for p in candidate.iterdir()),
            'configDefaultPermission':raw_scope.get('default_permissions'),'configReportsProfiles':isinstance(raw_scope.get('permissions'),dict),
            'layerKeys':[sorted(l.keys()) for l in layers], 'configOriginForDefault':cfg.get('origins',{}).get('default_permissions'),
            'listedProfiles':profiles.get('result',{}).get('data'), 'selected':applied(selected),
            'explicitBase':applied(explicit_base), 'unknownProfileError':invalid.get('error'), 'resumed':applied(resumed),
            'modelRequests':sum(x['method'] in ('turn/start','thread/shellCommand','command/exec') for x in requests)}
        assert report['candidateUnchanged'] and report['modelRequests']==0
        assert (report['selected']['profile'] or {}).get('id')=='fixture_selected'
        assert (report['explicitBase']['profile'] or {}).get('id')=='fixture_read'
        assert report['unknownProfileError']
        assert report['resumed']['profile']==report['selected']['profile'] and report['resumed']['threadId']==original
        assert all(report[k]['approval']=='never' and report[k]['cwdMatches'] for k in ('selected','explicitBase','resumed'))
    except Exception as e:
        error = e
    finally:
        proc.stdin.close()
        try:
            code = proc.wait(timeout=8)
        except subprocess.TimeoutExpired:
            proc.terminate()
            try:
                code = proc.wait(timeout=4)
            except subprocess.TimeoutExpired:
                proc.kill()
                code = proc.wait(timeout=4)
        report['exitCode'] = code
        (root / 'permission-observation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
        (root / 'raw.json').write_text(json.dumps({'requests':requests,'replies':replies},ensure_ascii=False,indent=2)+'\n')
    if error:
        raise error
    assert code == 0
    print(json.dumps(report,ensure_ascii=False))
