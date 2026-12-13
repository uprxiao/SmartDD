import {defineConfig} from 'vitest/config';
import {join} from 'node:path';
const source='/private/tmp/willyou-parent-delivery-build.7jq79w9_/source';
export default defineConfig({cacheDir:join(__dirname,'cache'),resolve:{alias:{'@frozen':join(source,'src'),'@shared':join(source,'src/shared'),'@root':source}},
  test:{include:['preflight.test.ts'],environment:'node',maxWorkers:1,fileParallelism:false}});
