import {defineConfig} from 'vitest/config';
import {join} from 'node:path';
const source='/private/tmp/willyou-review-runtime-bundle.g46zw5o3/source';
export default defineConfig({
  cacheDir:join(__dirname,'cache'),
  resolve:{alias:{'@frozen':join(source,'src'),'@shared':join(source,'src/shared'),'@root':source}},
  test:{include:['check-frozen.test.ts'],environment:'node',maxWorkers:1,fileParallelism:false},
});
