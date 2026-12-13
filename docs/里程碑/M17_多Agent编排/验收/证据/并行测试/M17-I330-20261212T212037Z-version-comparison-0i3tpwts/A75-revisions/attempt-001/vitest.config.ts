import {defineConfig} from 'vitest/config';
const root='/private/tmp/willyou-reviewed-integration-build.qb5t2j_q/source';
export default defineConfig({resolve:{alias:{'@frozen':root+'/src','@shared':root+'/src/shared','@root':root}},
  test:{include:['frozen-contract.test.ts'],environment:'node',maxWorkers:1,fileParallelism:false}});
