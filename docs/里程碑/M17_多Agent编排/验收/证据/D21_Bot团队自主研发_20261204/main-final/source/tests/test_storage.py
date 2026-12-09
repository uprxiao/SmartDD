import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from repair.storage import Storage
from repair.domain import RepairError, validate_new
from test_domain import FIELDS

NOW='2026-12-04T01:00:00Z'
DUE='2026-12-04T05:00:00Z'
class StorageTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)/'tickets.db'
        self.store=Storage(self.path)
    def test_concurrent_merge_and_reopen(self):
        stores=[self.store,Storage(self.path)]
        with ThreadPoolExecutor(2) as pool:
            results=list(pool.map(lambda s:s.create_or_merge(validate_new(FIELDS),NOW,DUE),stores))
        self.assertEqual(sorted(r['merged'] for r in results),[False,True])
        tickets=Storage(self.path).list()
        self.assertEqual(len(tickets),1)
        self.assertEqual((tickets[0]['version'],tickets[0]['report_count']),(2,2))
    def test_same_version_race(self):
        ticket=self.store.create_or_merge(validate_new(FIELDS),NOW,DUE)['ticket']
        def change(s):
            try: return s.transition(ticket['id'],1,'ASSIGNED',NOW,assignee=' Ann ')['version']
            except RepairError as e: return e.code
        with ThreadPoolExecutor(2) as pool:
            results=list(pool.map(change,[self.store,Storage(self.path)]))
        self.assertCountEqual(results,[2,'CONFLICT'])
        before=self.store.get(ticket['id'])
        with self.assertRaises(RepairError) as cm: self.store.transition(ticket['id'],1,'CLOSED',NOW)
        self.assertEqual(cm.exception.code,'CONFLICT')
        self.assertEqual(self.store.get(ticket['id']),before)
    def test_shared_instance_merge(self):
        with ThreadPoolExecutor(2) as pool:
            results=list(pool.map(lambda _: self.store.create_or_merge(validate_new(FIELDS),NOW,DUE),range(2)))
        self.assertEqual(len(self.store.list()),1)
        self.assertEqual(self.store.list()[0]['version'],2)
        self.assertCountEqual([r['merged'] for r in results],[True,False])
    def test_distinct_keys_and_initial_fields(self):
        original=self.store.create_or_merge(validate_new(FIELDS),NOW,DUE)['ticket']
        self.assertEqual(set(original),{'id','device_id','category','description','priority','reporter','state','assignee','rejection_reason','version','report_count','created_at','updated_at','sla_due_at','resolved_at'})
        self.assertIsNone(original['assignee']); self.assertIsNone(original['rejection_reason']); self.assertIsNone(original['resolved_at'])
        merged=self.store.create_or_merge(validate_new(dict(FIELDS,priority='P3',reporter='Other')), '2026-12-04T02:00:00Z','2026-12-07T09:00:00Z')['ticket']
        expected=dict(original,version=2,report_count=2,updated_at='2026-12-04T02:00:00Z')
        self.assertEqual(merged,expected)
        for fields in [dict(FIELDS,device_id='Other'),dict(FIELDS,category='electrical')]:
            self.assertFalse(self.store.create_or_merge(validate_new(fields),NOW,DUE)['merged'])
        self.assertEqual([t['id'] for t in Storage(self.path).list()],[1,2,3])
    def test_missing_and_invalid_rollback(self):
        with self.assertRaises(RepairError) as cm: self.store.transition(99,1,'ASSIGNED',NOW,assignee='A')
        self.assertEqual(cm.exception.code,'NOT_FOUND')
        t=self.store.create_or_merge(validate_new(FIELDS),NOW,DUE)['ticket']
        for version, state, extras in [(True,'ASSIGNED',{'assignee':'A'}),(1,'NEW',{}),(1,'ASSIGNED',{'assignee':' '}),(1,'ASSIGNED',{'assignee':'A','reason':'R'})]:
            with self.assertRaises(RepairError): self.store.transition(t['id'],version,state,NOW,**extras)
            self.assertEqual(self.store.get(t['id']),t)
