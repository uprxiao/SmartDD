// N7 from an actual completed main ledger. Modify only a private SQLite backup,
// never the real finished work; proves stale current PASS cannot authorize delivery.
import Database from 'better-sqlite3';
import {it,expect} from 'vitest';
import {D21Ledger} from './ledger.mjs';
import {realpathSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
it('D21 N7 stale actual prior PASS blocks delivery in a controlled copied ledger',async()=>{
 const root=realpathSync(process.env.D21_ROOT!),original=realpathSync(process.env.D21_COMPLETED_ROOT!);
 expect(root.startsWith('/private/tmp/willyou-d21-stale.')).toBe(true);expect(original.startsWith('/private/tmp/willyou-d21-main-fixed.')).toBe(true);expect(root!==original).toBe(true);
 const actual=JSON.parse(readFileSync(join(original,'receipt-resume-evidence','result.json'),'utf8'));
 const from=new Database(join(original,'ledger.sqlite'),{readonly:true});const dst=join(root,'copy.sqlite');await from.backup(dst);from.close();
 const db=new Database(dst);const ledger=new D21Ledger(db);
 const version=actual.finalIntegration;const before=ledger.canDeliver({integrationSha:version,oracle:true});expect(before.ready).toBe(true);
 const source=ledger.listTickets().find((t:any)=>ledger.listTickets().some((n:any)=>n.contract.dependencies.includes(t.ticket)));
 expect(source).toBeTruthy();
 const actualOld=ledger.snapshot().reviews.find((r:any)=>r.ticket===source.ticket&&r.sha===source.sha&&r.state==='current'&&r.verdict==='PASS');expect(actualOld).toBeTruthy();
 const invalidated=ledger.requestReReview(source.ticket,'N7 controlled re-review of actual previous PASS in copied DB');
 const after=ledger.canDeliver({integrationSha:version,oracle:true});expect(after.ready).toBe(false);
 const review=ledger.snapshot().reviews.find((r:any)=>r.receipt_id===actualOld.receipt_id);expect(review.state).toBe('expired');expect(invalidated.length).toBeGreaterThan(0);
 const real=new Database(join(original,'ledger.sqlite'),{readonly:true});const unchanged=real.prepare('SELECT state FROM d21_reviews WHERE receipt_id=?').get(actualOld.receipt_id) as any;expect(unchanged.state).toBe('current');real.close();
 writeFileSync(join(root,'stale-result.json'),JSON.stringify({pass:true,source:'copy of actual completed main SQLite; candidate N7 control only; no original state changed',actualOldReview:actualOld,afterReviewState:review.state,invalidated,gateBefore:before,gateAfter:after,originalReviewUnchanged:unchanged.state,newNativeTurns:0},null,2));db.close();
},30000);
