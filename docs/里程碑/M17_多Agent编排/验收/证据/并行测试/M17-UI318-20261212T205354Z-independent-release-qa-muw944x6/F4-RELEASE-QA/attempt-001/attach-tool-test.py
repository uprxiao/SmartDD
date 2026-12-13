from pathlib import Path
from hashlib import sha256
import json

r=Path('/private/tmp/willyou-independent-release-qa.muw944x6')
assert r.resolve()==r and sha256((r/'inputs.json').read_bytes()).hexdigest()=='b00d512861c132fb3ae5518e65ec8d765ba409c50c2517f0bafe808b881846a0'
relative='src/main/core/bots/plan-service.test.ts'
p=r/'source'/relative
assert p.resolve()==p
assert sha256(p.read_bytes()).hexdigest()==json.loads((r/'inputs.json').read_text())[relative]
(r/'plan-service.before-tool.ts').write_bytes(p.read_bytes())
case=r/'delivery-tool.test-body.ts'
assert case.resolve()==case
p.write_text(p.read_text()+case.read_text())
