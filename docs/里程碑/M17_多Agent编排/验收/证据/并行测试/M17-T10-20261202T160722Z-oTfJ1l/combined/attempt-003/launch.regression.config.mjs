import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
const root=import.meta.dirname;
if(!process.env.WILLYOU_TEST_CACHE_DIR) throw Error('private cache required');
export default defineConfig({root,cacheDir:process.env.WILLYOU_TEST_CACHE_DIR,resolve:{alias:{'@root':root,'@shared':resolve(root,'src/shared'),'@main':resolve(root,'src/main'),'@renderer':resolve(root,'src/renderer')}}, test:{include:['src/main/core/agent/switching.candidate-probe.test.ts','src/main/core/capabilities/skill-projection.test.ts'],environment:'node',maxWorkers:1,testTimeout:20000,hookTimeout:10000}});
