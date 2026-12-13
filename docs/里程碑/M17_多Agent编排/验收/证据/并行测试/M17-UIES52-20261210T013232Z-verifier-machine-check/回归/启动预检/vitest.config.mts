import {defineConfig} from 'vitest/config';
const source='/Users/hx/hx/hxWork/SmartDD';
export default defineConfig({root:'/private/tmp/willyou-transfer-preflight.efq4T8ND/regression',
  cacheDir:'/private/tmp/willyou-transfer-preflight.efq4T8ND/regression/vite-cache',
  resolve:{alias:{'@root':source,'@shared':source+'/src/shared','@main':source+'/src/main'}},
  test:{include:['testing/*.test.ts'],environment:'node',maxWorkers:1}});
