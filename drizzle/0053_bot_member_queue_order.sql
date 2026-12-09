CREATE TABLE IF NOT EXISTS bot_member_queue_order (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id TEXT NOT NULL REFERENCES bot_instances(id),
  work_admission_id TEXT UNIQUE REFERENCES bot_admissions(id),
  group_message_id TEXT UNIQUE REFERENCES bot_group_question_admissions(message_id),
  source TEXT NOT NULL CHECK (source IN ('actual-accepted','historical-migration')),
  CHECK ((work_admission_id IS NULL) <> (group_message_id IS NULL))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS bot_member_queue_order_member_idx ON bot_member_queue_order(member_id,sequence);
--> statement-breakpoint
-- Preserve the existing per-lane order and recorded time. Earlier
-- development databases may not contain evidence of a cross-lane time tie;
-- those rows are explicitly identified as migration order, not new receipts.
INSERT OR IGNORE INTO bot_member_queue_order(member_id,work_admission_id,group_message_id,source)
SELECT member_id,work_id,group_id,'historical-migration' FROM (
 SELECT *,MAX(created_at) OVER (PARTITION BY lane ORDER BY local_order ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS stable_time FROM (
  SELECT member_id,id AS work_id,NULL AS group_id,created_at,0 AS lane,sequence AS local_order FROM bot_admissions
  UNION ALL
  SELECT member_id,NULL AS work_id,message_id AS group_id,created_at,1 AS lane,rowid AS local_order FROM bot_group_question_admissions
 )
) ORDER BY stable_time,lane,local_order;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS bot_member_queue_order_work_insert
AFTER INSERT ON bot_admissions
BEGIN
  INSERT INTO bot_member_queue_order(member_id,work_admission_id,source) VALUES(NEW.member_id,NEW.id,'actual-accepted');
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS bot_member_queue_order_group_insert
AFTER INSERT ON bot_group_question_admissions
BEGIN
  INSERT INTO bot_member_queue_order(member_id,group_message_id,source) VALUES(NEW.member_id,NEW.message_id,'actual-accepted');
END;
