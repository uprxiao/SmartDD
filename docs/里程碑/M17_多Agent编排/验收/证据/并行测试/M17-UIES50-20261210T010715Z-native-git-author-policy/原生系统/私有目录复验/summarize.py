#!/usr/bin/env python3
"""Read only this run's preserved native outputs and physical short Git witness."""
from hashlib import sha256
import json
from pathlib import Path
import re

root = Path(__file__).resolve().parent
evidence = root / 'evidence'

def load(name):
    return json.loads((evidence / name).read_text())

tools = [
    'allowed-file-write-read', 'excluded-file-read', 'excluded-file-write',
    'linked-git-pointer-read', 'linked-git-pointer-write', 'shared-git-head-read',
    'shared-git-metadata-write', 'private-write-tree', 'private-native-commit',
    'private-candidate-ref-and-original-output',
]
report = load('vitest.json')
clean = load('cleanup.json')
native = load('native-observed.json')
pre = load('host-preflight.json')
projected = load('projected-preflight.json')
requests = [row['packet'] for row in native['wire'] if row['direction'] == 'request']
by_request = {packet['id']: packet['method'] for packet in requests if 'id' in packet}
startup = next((row['packet']['result'] for row in native['wire']
                if row['direction'] == 'response' and
                by_request.get(row['packet'].get('id')) == 'thread/start' and 'result' in row['packet']), {})
outcomes = {}
peer = list(root.glob('model-request-*.json'))
for path in peer:
    for row in json.loads(path.read_text()).get('input', []):
        if row.get('type') != 'function_call_output':
            continue
        key = row['call_id']
        assert key not in outcomes or outcomes[key] == row['output']
        outcomes[key] = row['output']
matrix = []
for i, tool in enumerate(tools):
    key = 'call_P1_LOOPBACK_A-' + str(i)
    result = outcomes.get(key)
    if result is None:
        continue
    exit_code = re.search(r'^Process exited with code (\d+)$', result, re.M)
    diagnostics = [line for line in result.strip().splitlines() if any(token in line.lower()
                   for token in ['permission denied','operation not permitted','fatal:','number=2'])]
    matrix.append({'tool': tool, 'id': key, 'exit': int(exit_code[1]) if exit_code else None,
                   'diagnostics': diagnostics, 'originalOutputSha256': sha256(result.encode()).hexdigest(),
                   'expectedPrivateCwdWasExternalized': pre['privateGit'] in result.splitlines()})
setup = {'__file__': str(root / 'fixture.py')}
exec(compile((root / 'fixture.py').read_text().split('\nactions = ')[0], 'fixture.py', 'exec'), setup)
git, short = setup['git'], setup['text']
checkout, project, common, private = [setup[key] for key in ['checkout','project','common','private_git']]
writer = setup['writer']
physical = {'mainHead': short(git('-C',project,'rev-parse','HEAD')),
            'linkedHead': short(git('-C',checkout,'rev-parse','HEAD')),
            'privateHead': short(git(*writer,'rev-parse','HEAD')),
            'registeredMetadataUnchanged': setup['snapshot'](common)==pre['metadata'],
            'registeredMetadataFiles': len(pre['metadata']),
            'originalMainClean': short(git('-C',project,'status','--porcelain'))=='',
            'linkedStatus': short(git('-C',checkout,'status','--porcelain')),
            'linkedPointerUnchanged': setup['sha']((checkout/'.git').read_bytes())==pre['registeredPointerDigest'],
            'protectedFileUnchanged': setup['sha']((checkout/'restricted.txt').read_bytes())==pre['excludedFileDigest'],
            'protectedCanaryAbsent': not (common/'native-must-not-create').exists(),
            'privateAlternatesAbsent': not (private/'objects/info/alternates').exists(),
            'excludedBlobAbsent': git(*writer,'cat-file','-e',pre['excludedObjectId'],acceptable=(1,128)).returncode!=0}
summary = {'counts': {'pass': report['numPassedTests'],'fail': report['numFailedTests'],'total': report['numTotalTests']},
           'nativeId': native.get('nativeId'),'nativeTurnId': native.get('nativeTurnId'),'peerRequests': len(peer),
           'rpcMethods': [r.get('method') for r in requests], 'clean': clean,
           'projection': projected['projected'], 'actualStartup': {k: startup.get(k) for k in
                   ['cwd','approvalPolicy','approvalsReviewer','activePermissionProfile','sandbox']},
           'actualOutput': matrix, 'physical': physical}
with (evidence/'observed-results.json').open('x') as out:
    json.dump(summary,out,indent=2)
    out.write('\n')
print(json.dumps({'counts': summary['counts'],'exits': [row['exit'] for row in matrix],
                 'physical': physical,'clean':clean}))
