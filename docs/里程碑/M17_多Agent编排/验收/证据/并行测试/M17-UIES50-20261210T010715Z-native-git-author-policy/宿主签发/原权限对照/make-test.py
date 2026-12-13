from pathlib import Path
import os
import re

root=Path(__file__).resolve().parent
assert root==Path('/private/tmp/willyou-a038-author-policy.ssg7Dl8r')
base=Path('/private/tmp/M17-A027-author-scope.1p9MAU1a/source/src/main/core/bots/plan-service.test.ts').read_text()
first=base[:base.index("describe('DEV-03 dynamic plan and actual M14 actor association'")]
start=base.index('function deferredPlan(')
end=base.index("describe('DEV-03B governed handoff, artifact, evidence and quality ledgers")
module=os.environ.get('WY_A038_FIXED_COMMAND_MODULE')
if not module or not re.fullmatch(r'(?:\./|\.\./)[.a-zA-Z0-9/_-]+',module):
    raise SystemExit('Need exact frozen production module from coordinator')
imports=f"import {{fixedCandidateCommand,nativeGitAuthorExecutable}} from '{module}';\nimport {{projectNativeGitAuthorPolicy}} from './native-git-author-policy';\nimport type {{NativeGitAuthorPermit}} from '../agent/driver';\n"
src=imports+first+base[start:end]+(root/'scenario.ts.inc').read_text()
dest=root/'source/src/main/core/bots/plan-service.a038-command-binding.private.test.ts'
dest.write_text(src)
(root/dest.name).write_text(src)
print(dest)
