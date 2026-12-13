from pathlib import Path
from struct import unpack_from
from hashlib import sha256
import json, subprocess

old = Path('/private/tmp/willyou-a070-provider-diagnostic.BRAR1k2f')
new = Path(__file__).resolve().parent
relative = 'package/mac-arm64/WillYou.app/Contents/Resources/agent-browser/arm64/agent-browser'

def identity(root):
    file = root / relative
    binary = file.read_bytes()
    source = root / ('build-source' if root == old else 'source')
    assert binary == (source / 'out/agent-browser/arm64/agent-browser').read_bytes()
    spec = json.loads((source / 'out/agent-browser/SOURCE.json').read_text())
    assert next(v for v in spec.pop('files') if v['arch'] == 'arm64')['sha256'] == sha256(binary).hexdigest()
    version = subprocess.run([file, '--version'], check=True, capture_output=True, text=True, timeout=8).stdout.strip()
    return binary, {'sha256': sha256(binary).hexdigest(), 'bytes': len(binary), 'version': version, 'sourceSpec': spec}

def nondeterministic_regions(binary):
    magic, _, _, _, count = unpack_from('<5I', binary)
    assert magic == 0xfeedfacf
    pos, regions = 32, {}
    for _ in range(count):
        command, size = unpack_from('<2I', binary, pos)
        if command == 0x1b:
            regions['Mach-O UUID bytes'] = (pos + 8, pos + 24)
        if command == 0x1d:
            start, length = unpack_from('<2I', binary, pos + 8)
            regions['ad hoc code-signing payload bytes'] = (start, start + length)
        pos += size
    return regions

before, previous = identity(old)
after, current = identity(new)
assert previous['version'] == current['version'] and previous['sourceSpec'] == current['sourceSpec']
regions = nondeterministic_regions(before)
assert len(before) == len(after) and regions == nondeterministic_regions(after)
counts = dict.fromkeys([*regions, 'other bytes'], 0)
for offset, (x, y) in enumerate(zip(before, after)):
    if x != y:
        key = next((name for name, (start, end) in regions.items() if start <= offset < end), 'other bytes')
        counts[key] += 1
assert counts['other bytes'] == 0, counts
(new / 'browser-delta.json').write_text(json.dumps({'previous': previous, 'current': current, 'byteDifference': counts}, indent=2) + '\n')
print(counts)
