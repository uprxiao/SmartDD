import tempfile
import unittest
from pathlib import Path
from repair.domain import RepairError
from repair.storage import Storage
from repair.service import RepairService
from test_domain import FIELDS

class ServiceTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.service=RepairService(Storage(Path(self.tmp.name)/'db'),lambda:'2026-12-04T09:00:00+08:00')
    def test_full_paths_and_merge(self):
        t=self.service.create(FIELDS)['ticket']
        self.assertEqual((t['version'],t['report_count'],t['state'],t['created_at'],t['sla_due_at']), (1,1,'NEW','2026-12-04T01:00:00Z','2026-12-04T05:00:00Z'))
        merged=self.service.create(dict(FIELDS,priority='P3',description='Other'))
        self.assertTrue(merged['merged']); self.assertEqual(merged['ticket']['description'],'Fault')
        t=merged['ticket']
        for state, extras in [('ASSIGNED',{'assignee':' Ann '}),('IN_PROGRESS',{}),('AWAITING_ACCEPTANCE',{}),('CLOSED',{})]:
            t=self.service.transition(t['id'],dict(version=t['version'],state=state,**extras))
        self.assertEqual((t['version'],t['assignee'],t['resolved_at']),(6,'Ann','2026-12-04T01:00:00Z'))
        new=self.service.create(FIELDS)['ticket']; self.assertGreater(new['id'],t['id'])
        for state, extras in [('ASSIGNED',{'assignee':'Bob'}),('IN_PROGRESS',{}),('AWAITING_ACCEPTANCE',{}),('REJECTED',{'reason':' Bad '})]:
            new=self.service.transition(new['id'],dict(version=new['version'],state=state,**extras))
        self.assertEqual(new['rejection_reason'],'Bad')
    def test_invalid_no_changes(self):
        t=self.service.create(FIELDS)['ticket']
        for payload in [None,{}, {'version':True,'state':'ASSIGNED','assignee':'A'}, {'version':1,'state':'ASSIGNED'}, {'version':1,'state':'CLOSED'}, {'version':1,'state':'ASSIGNED','assignee':'A','reason':'X'}]:
            with self.assertRaises(RepairError): self.service.transition(t['id'],payload)
            self.assertEqual(self.service.get(t['id']),t)
        for id_ in [True,0,-1,'1',None]:
            with self.assertRaises(RepairError) as cm: self.service.get(id_)
            self.assertEqual(cm.exception.code,'INVALID')
        with self.assertRaises(RepairError) as cm: self.service.get(999)
        self.assertEqual(cm.exception.code,'NOT_FOUND')
    def test_terminal_and_stale_paths(self):
        t=self.service.create(FIELDS)['ticket']
        for state, extras in [('ASSIGNED',{'assignee':'A'}),('IN_PROGRESS',{}),('AWAITING_ACCEPTANCE',{}),('REJECTED',{'reason':'R'})]:
            old=t
            t=self.service.transition(t['id'],dict(version=t['version'],state=state,**extras))
            with self.assertRaises(RepairError) as cm:
                self.service.transition(t['id'],dict(version=old['version'],state=state,**extras))
            self.assertEqual(cm.exception.code,'CONFLICT')
            self.assertEqual(self.service.get(t['id']),t)
        for state in ['NEW','REJECTED','CLOSED']:
            with self.assertRaises(RepairError): self.service.transition(t['id'],{'version':t['version'],'state':state})
            self.assertEqual(self.service.get(t['id']),t)
        self.assertFalse(self.service.create(FIELDS)['merged'])
    def test_stale_precedes_illegal_optional_state(self):
        t=self.service.create(FIELDS)['ticket']
        current=self.service.transition(t['id'],{'version':1,'state':'ASSIGNED','assignee':'A'})
        with self.assertRaises(RepairError) as cm:
            self.service.transition(t['id'],{'version':1,'state':'NEW','assignee':None})
        self.assertEqual(cm.exception.code,'CONFLICT')
        with self.assertRaises(RepairError) as cm:
            self.service.transition(t['id'],{'version':2,'state':'IN_PROGRESS','assignee':None})
        self.assertEqual(cm.exception.code,'INVALID')
        self.assertEqual(self.service.get(t['id']),current)


class LargeIdentifierTests(unittest.TestCase):
    def test_positive_ids_outside_sqlite_range_are_not_found(self):
        service = RepairService(Storage(':memory:'), lambda: '2026-12-04T01:00:00Z')
        original = service.create(FIELDS)['ticket']
        for ticket_id in [2**63 - 1, 2**63, 2**100]:
            for operation in [lambda: service.get(ticket_id),
                              lambda: service.transition(ticket_id, {'version': 1, 'state': 'ASSIGNED', 'assignee': 'A'})]:
                with self.subTest(ticket_id=ticket_id, operation=operation):
                    with self.assertRaises(RepairError) as cm:
                        operation()
                    self.assertEqual(cm.exception.code, 'NOT_FOUND')
                    self.assertTrue(str(cm.exception))
                    self.assertEqual(service.list(), [original])
        # A failed transition must release its transaction so later writes work.
        updated = service.transition(original['id'], {'version': 1, 'state': 'ASSIGNED', 'assignee': 'A'})
        self.assertEqual(updated['version'], 2)
