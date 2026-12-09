import { uptime } from 'node:os';
import type Database from 'better-sqlite3';
import { z } from 'zod';

export type LaunchClockSample={trusted:boolean;time:number};
const persisted=z.object({last_wall:z.number().int().nonnegative(),last_uptime:z.number().int().nonnegative(),effective_time:z.number().int().nonnegative()});

/**
 * All launch state transitions sample a durable, conservative clock under the
 * same SQLite write transaction. System uptime prevents a slowed wall clock
 * extending an existing reservation. A rollback or boot change does not
 * authorize any pending preparation; a subsequent good reading can establish
 * a fresh checkpoint after the old outstanding requests are rejected.
 */
export class BotLaunchClock {
  constructor(private readonly db:Database.Database,private readonly wall:()=>number=Date.now,
    private readonly monotonic:()=>number=()=>Math.floor(uptime()*1000)) {}
  sample():LaunchClockSample {
    if(!this.db.inTransaction)throw new Error('启动时间须在原请求事务内核验');
    const raw=this.db.prepare('SELECT last_wall,last_uptime,effective_time FROM bot_launch_clock WHERE id=1').get();
    const old=raw?persisted.parse(raw):null;
    const wall=this.wall(),mono=this.monotonic();
    if(!Number.isSafeInteger(wall)||wall<0||!Number.isSafeInteger(mono)||mono<0)
      return {trusted:false,time:old?.effective_time??0};
    const untrusted=old!==null&&(wall<old.last_wall||mono<old.last_uptime);
    const elapsed=old&&!untrusted?mono-old.last_uptime:0;
    const time=Math.max(wall,old?old.effective_time+elapsed:0);
    if(!Number.isSafeInteger(time))return {trusted:false,time:old?.effective_time??0};
    if(untrusted){
      // Do not forget a rollback while an original request is still live.
      // If all such requests have already been terminally settled, a new
      // sample on the new boot can safely restart the future clock.
      if(!this.db.prepare("SELECT 1 FROM bot_launch_preparations WHERE state='prepared' LIMIT 1").get()&&wall>=old.last_wall){
        this.db.prepare('UPDATE bot_launch_clock SET last_wall=?,last_uptime=?,effective_time=? WHERE id=1').run(wall,mono,time);
      }
      return {trusted:false,time};
    }
    this.db.prepare('INSERT INTO bot_launch_clock(id,last_wall,last_uptime,effective_time) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET last_wall=excluded.last_wall,last_uptime=excluded.last_uptime,effective_time=excluded.effective_time').run(wall,mono,time);
    return {trusted:true,time};
  }
}
