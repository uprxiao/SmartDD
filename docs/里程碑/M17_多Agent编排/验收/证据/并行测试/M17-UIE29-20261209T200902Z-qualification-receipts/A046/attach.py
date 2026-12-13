from pathlib import Path
r=Path.cwd()
t=(r/'old-feedback.snapshot').read_text()
t=t[:t.index("it('A046 original delivered Work")]
t="""import {runBundledMigrations} from '../../db/migrations';
import {ApplicationToolService} from '../applications/tool-service';
import {CapabilityRunRegistry} from '../applications/run-registry';
import {CapabilitySessionRegistry} from '../applications/session-registry';
import {ResourceStore} from '../applications/resource-store';
import {HostBusinessRequests} from '../agent/host-business-requests';
"""+t+(r/'terminal-external.ts').read_text()
(r/'source/src/main/core/bots/a046-focused-old-external.test.ts').write_text(t)
p=r/'source/src/main/core/agent/drivers/claude-sdk.test.ts'
orig=(Path('/private/tmp/willyou-a038-live-source-y0pNs3ym/source')/p.relative_to(r/'source')).read_text()
imports="""import Database from 'better-sqlite3';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {runBundledMigrations} from '../../../db/migrations';
import {OfficialBotMethods} from '../../bots/official-methods';
"""
p.write_text(imports+orig+'\n'+(r/'direct-file-permission.ts').read_text())
