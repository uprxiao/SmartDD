from pathlib import Path
root=Path(__file__).resolve().parent
s=(root/'fixture-original.ts').read_text()
def replace(a,b):
    global s
    assert s.count(a)==1,a
    s=s.replace(a,b,1)
replace("import { WILLYOU_PRIVATE_A033_ROOT } from './a033-private-root';","const WILLYOU_PRIVATE_A033_ROOT=process.env.WILLYOU_A033_ROOT!;\nif (!WILLYOU_PRIVATE_A033_ROOT.startsWith('/private/tmp/willyou-a033-missing-same-sha.')) throw Error('Private test only');")
replace('/private/tmp/willyou-a095-qualification.RLiipfQc/package/mac-arm64/WillYou.app/Contents/Resources/native','/private/tmp/willyou-a033-recovery-code.qGaZtbav/package/mac-arm64/WillYou.app/Contents/Resources/native')
replace("authority={dispatch:true,actions:true,drain:true,retained:true,reattempt:true,lifecycle:","authority={dispatch:true,actions:true,drain:true,retained:true,reattempt:true,softwareRetry:undefined as ((old:ReturnType<BotAttemptService['row']>)=>boolean)|undefined,lifecycle:")
replace("authorizeReattempt:(old,reason)=>authority.lifecycle?","authorizeReattempt:(old,reason)=>reason==='verification-retry'&&authority.softwareRetry?authority.softwareRetry(old):authority.lifecycle?")
replace("  f.store.endTurn(f.actor.turnId,'completed');",(root/'negative.ts').read_text()+"  f.store.endTurn(f.actor.turnId,'completed');")
s=s[:s.index("it('A033 on original package services")]
s+="it('A033 candidate SHA missing a mandatory file cannot retry despite healthy bundled runtime',async()=>{ await seed('BLOCKED'); },50000);\n"
(root/'fixture-current.ts').write_text(s)
(root/'source/src/main/core/bots/a033-missing-same-sha.private.test.ts').write_text(s)
