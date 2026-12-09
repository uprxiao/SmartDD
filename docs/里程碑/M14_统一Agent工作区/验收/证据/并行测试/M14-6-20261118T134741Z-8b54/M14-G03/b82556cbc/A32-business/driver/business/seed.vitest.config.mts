import { defineConfig } from 'vitest/config';
export default defineConfig({
  cacheDir: new URL('./seed-cache', import.meta.url).pathname,
  resolve: { alias: {'@root': '/private/tmp/willyou-m14-stage6.WRvdST/source', '@shared': '/private/tmp/willyou-m14-stage6.WRvdST/source/src/shared', '@main': '/private/tmp/willyou-m14-stage6.WRvdST/source/src/main', '@renderer': '/private/tmp/willyou-m14-stage6.WRvdST/source/src/renderer'} },
  server: { fs: { allow: ['/private/tmp/willyou-m14-stage6.WRvdST/source', '/private/tmp/willyou-m14-stage6.WRvdST/g03/prep-next/a32-recheck/business'] } },
  test: { dir: '/private/tmp/willyou-m14-stage6.WRvdST/g03/prep-next/a32-recheck/business', include: ['**/seed.test.ts'], environment: 'node', maxWorkers: 1 },
});
