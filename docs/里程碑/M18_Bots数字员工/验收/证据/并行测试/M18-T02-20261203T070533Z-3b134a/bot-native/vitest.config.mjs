import {resolve} from 'node:path';
import {defineConfig} from 'vitest/config';
const root=resolve(import.meta.dirname,'..');
export default defineConfig({root,cacheDir:process.env.WILLYOU_TEST_CACHE_DIR,resolve:{alias:{'@root':root,'@shared':resolve(root,'src/shared'),'@main':resolve(root,'src/main'),'@renderer':resolve(root,'src/renderer')}},test:{include:['research/*.probe.test.ts'],environment:'node',maxWorkers:1,testTimeout:600000,hookTimeout:30000}})
