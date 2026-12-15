import type Database from 'better-sqlite3';
import {z} from 'zod';

/** One SQLite sequence records the accepted order of the two operations
 * that compete for the same stable member. Clock ties and clock changes
 * cannot reorder new requests; rearming the original retains its position. */
export function managedMemberQueueSequence(db:Database.Database,memberId:string,lane:'work'|'group',id:string){
  const column=lane==='work'?'work_admission_id':'group_message_id';
  return z.number().int().positive().safeParse(db.prepare(`SELECT sequence FROM bot_member_queue_order WHERE member_id=? AND ${column}=?`).pluck().get(memberId,id));
}
/** Missing ordering evidence is a local admission block, not a license
 * to overtake a potentially earlier member request. */
export function managedMemberQueueOrderComplete(db:Database.Database,memberId:string){
  return !db.prepare(`
    -- Work claims use the original admission sequence, while group
    -- questions compare the shared order. Both must agree on every
    -- still-queued pair, even after rearming an older admission.
    SELECT 1 FROM (
      SELECT q.sequence AS position, LAG(q.sequence) OVER (ORDER BY a.sequence) AS prior
      FROM bot_admissions a LEFT JOIN bot_member_queue_order q
        ON q.work_admission_id=a.id AND q.member_id=a.member_id
      WHERE a.member_id=? AND a.state='queued'
    ) WHERE position IS NULL OR position<=0 OR position<=prior
    UNION ALL
    SELECT 1 FROM bot_group_question_admissions a LEFT JOIN bot_member_queue_order q ON q.group_message_id=a.message_id AND q.member_id=a.member_id
    WHERE a.member_id=? AND a.state='queued' AND q.sequence IS NULL LIMIT 1`).get(memberId,memberId);
}
