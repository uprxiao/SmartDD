import {defineConfig} from 'vitest/config';
import {join} from 'node:path';
const source=join(__dirname,'source');
export default defineConfig({resolve:{alias:{'@frozen':join(source,'src'),'@shared':join(source,'src/shared'),'@root':source}},
  test:{include:['preflight.test.ts'],environment:'node',maxWorkers:1,fileParallelism:false}});
