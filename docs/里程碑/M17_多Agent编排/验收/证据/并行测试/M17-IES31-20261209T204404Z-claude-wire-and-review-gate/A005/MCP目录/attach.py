from pathlib import Path
root=Path(__file__).resolve().parent
src=(root/'original-driver.snapshot').read_text()
src=src[:src.index("it('A070/A073 original rework")]
src=src.replace("types,unknown,noEffect}", "types,unknown,noEffect}")
src=src.replace("  control,qualify", "  control,qualify")
src=src.replace("finish,admission,accepted,native,runtime};","finish,admission,accepted,native,runtime,hostTools};",1)
frame="""import {spawnSync} from 'node:child_process';
import {nativeProbeMcpSource} from './native-probe-mcp';
import {managedHostToolNames} from './host-tools';
"""
(root/'source/src/main/core/bots/a005-prep-schema.private.test.ts').write_text(frame+src+(root/'catalog-fixture.ts').read_text())
