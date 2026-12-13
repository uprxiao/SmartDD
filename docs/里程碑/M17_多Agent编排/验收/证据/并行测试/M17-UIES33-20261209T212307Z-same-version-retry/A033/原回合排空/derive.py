from pathlib import Path
root=Path(__file__).resolve().parent
repo=root/'source'
original=(repo/'src/main/core/bots/plan-service.test.ts').read_text()
base=original[:original.index("describe(")]+original[original.index('function deferredPlan('):original.index("describe('DEV-03B")]
if 'function executionFixture(' not in base:
  raise SystemExit('fixture boundaries must be verified')
imports="""import { NativeDocumentWorkRuntime } from './native-document-work';
import { BotNativeQualification } from './native-qualification';
import { BotContextRuntime } from './context-runtime';
"""
# Profile observation is already imported in the original scaffold.
if "import { BotNativeQualification," in base:
  imports=imports.replace("import { BotNativeQualification } from './native-qualification';\n","")
base=imports+base
base=base.replace("reattempt:true,lifecycle:", "reattempt:true,host:undefined as BotContextRuntime|undefined,lifecycle:")
base=base.replace("authorizeReattempt:(old,reason)=>authority.lifecycle?", "authorizeReattempt:(old,reason)=>authority.host?authority.host.authorizeReattempt(old,reason):authority.lifecycle?")
assert "authority.host.authorizeReattempt(old,reason)" in base
(repo/'src/main/core/bots/a033-lifecycle.private.test.ts').write_text(base+(root/'exercise.ts').read_text())
(root/'fixture.ts').write_text(base+(root/'exercise.ts').read_text())
