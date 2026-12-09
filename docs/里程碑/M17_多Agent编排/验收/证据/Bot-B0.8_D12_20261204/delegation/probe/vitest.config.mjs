import {defineConfig} from 'vitest/config';
export default defineConfig({
 root:"/Users/liubu/hx/4.uprxiao/SmartDD",
 cacheDir:"/tmp/d12-delegation/cache-probe",
 resolve:{alias:{'@root':"/Users/liubu/hx/4.uprxiao/SmartDD",'@shared':"/Users/liubu/hx/4.uprxiao/SmartDD/src/shared",'@main':"/Users/liubu/hx/4.uprxiao/SmartDD/src/main",'@renderer':"/Users/liubu/hx/4.uprxiao/SmartDD/src/renderer"}},
 test:{include:["/tmp/d12-delegation/probe/*.test.ts"],environment:'node',maxWorkers:1}
});
