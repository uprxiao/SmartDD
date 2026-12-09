import unittest
from repair.domain import RepairError, validate_new, allowed_transition

FIELDS = dict(device_id=' Device ', category='network', description=' Fault ', priority='P1', reporter=' User ')

class DomainTests(unittest.TestCase):
    def test_normalize_without_mutation(self):
        self.assertEqual(validate_new(FIELDS), dict(device_id='Device', category='network', description='Fault', priority='P1', reporter='User'))
        self.assertEqual(FIELDS['device_id'], ' Device ')
    def test_invalid(self):
        for value in [None, [], {}, dict(FIELDS, extra=1), dict(FIELDS, priority='p1'), dict(FIELDS, reporter=True), dict(FIELDS, description=' '), dict(FIELDS, device_id='a'*41)]:
            with self.subTest(value=value), self.assertRaises(RepairError) as cm:
                validate_new(value)
            self.assertEqual(cm.exception.code, 'INVALID')
    def test_edges(self):
        path = ['NEW','ASSIGNED','IN_PROGRESS','AWAITING_ACCEPTANCE','CLOSED','REJECTED']
        edges = {('NEW','ASSIGNED'),('ASSIGNED','IN_PROGRESS'),('IN_PROGRESS','AWAITING_ACCEPTANCE'),('AWAITING_ACCEPTANCE','CLOSED'),('AWAITING_ACCEPTANCE','REJECTED')}
        for a in path:
            for b in path:
                self.assertEqual(allowed_transition(a,b), (a,b) in edges)
    def test_all_field_boundaries(self):
        for name, limit in [('device_id',40),('description',300),('reporter',80)]:
            for size in [1,limit]:
                self.assertEqual(validate_new(dict(FIELDS,**{name:'x'*size}))[name],'x'*size)
            for value in ['', ' ', 'x'*(limit+1), 1, None, []]:
                with self.assertRaises(RepairError): validate_new(dict(FIELDS,**{name:value}))
        for name in FIELDS:
            missing=dict(FIELDS); del missing[name]
            with self.assertRaises(RepairError): validate_new(missing)
        for name, values in [('category',['Network','other',[],None]),('priority',['p1','P4',True,{}])]:
            for value in values:
                with self.assertRaises(RepairError): validate_new(dict(FIELDS,**{name:value}))
