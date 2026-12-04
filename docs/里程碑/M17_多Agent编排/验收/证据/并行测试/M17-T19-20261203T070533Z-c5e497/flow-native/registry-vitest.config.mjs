import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
const root=import.meta.dirname,repo='/Users/liubu/hx/4.uprxiao/SmartDD';
export default defineConfig({
 root,cacheDir:resolve(root,'registry-runtime','vite-cache'),
 resolve:{alias:{'@root':repo,'@main':resolve(repo,'src/main'),'@shared':resolve(repo,'src/shared'),'@renderer':resolve(repo,'src/renderer')}},
 test:{include:['registry-scope.test.ts'],environment:'node',maxWorkers:1,pool:'forks'}
});
