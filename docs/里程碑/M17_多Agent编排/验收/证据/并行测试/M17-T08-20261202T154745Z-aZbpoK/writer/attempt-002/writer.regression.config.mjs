import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
const root=import.meta.dirname;
if(!process.env.WILLYOU_TEST_CACHE_DIR) throw Error('private cache required');
export default defineConfig({root,cacheDir:process.env.WILLYOU_TEST_CACHE_DIR,resolve:{alias:{'@root':root,'@shared':resolve(root,'src/shared'),'@main':resolve(root,'src/main'),'@renderer':resolve(root,'src/renderer')}},test:{include:['src/main/core/agent/host-business-requests.test.ts','src/main/core/agent/manual-terminal.test.ts','src/main/core/agent/git-workspaces.test.ts','src/main/core/agent/switching.test.ts','src/main/core/agent/owned-command.integration.test.ts','src/main/pty-manager.test.ts'],environment:'node',maxWorkers:1,testTimeout:30000,hookTimeout:10000}});
