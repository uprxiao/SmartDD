// Development research harness, separate from production tests and code.
import {resolve, relative} from 'node:path';
import {defineConfig} from 'vitest/config';
const root=resolve(import.meta.dirname,'../../../../..');
if(!process.env.WILLYOU_TEST_CACHE_DIR)throw new Error('private WILLYOU_TEST_CACHE_DIR required');
export default defineConfig({
  root, cacheDir:process.env.WILLYOU_TEST_CACHE_DIR,
  resolve:{alias:{'@root':root,'@shared':resolve(root,'src/shared'),'@main':resolve(root,'src/main'),'@renderer':resolve(root,'src/renderer')}},
  test:{include:[relative(root,import.meta.dirname)+'/*.probe.test.ts'],environment:'node',maxWorkers:1}
});
