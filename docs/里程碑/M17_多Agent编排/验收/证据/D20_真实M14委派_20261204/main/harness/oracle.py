"""D20 frozen business oracle, independent of the native authors."""
import unittest, copy
from policy import assess
from ledger import build
from report import summarize

def row(id="T1", employee="Amy", category="transport", amount="12.50", date="2026-12-04"):
    return dict(id=id, employee=employee, category=category, amount=amount, date=date)

class Business(unittest.TestCase):
    def test_valid_cents(self):
        self.assertEqual(assess(row())['cents'],1250)
        self.assertEqual(assess(row(amount='10'))['cents'],1000)
        self.assertEqual(assess(row(amount='0.1'))['cents'],10)
    def test_caps(self):
        for cat,cap in [('transport',20000),('meal',10000),('lodging',50000)]:
            a=assess(row(category=cat,amount='10000.00'))
            self.assertEqual((a['cents'],a['reimbursable'],a['reason']),(1000000,cap,'capped'))
    def test_equal_cap_ok(self):
        a=assess(row(category='meal',amount='100.00'));self.assertEqual((a['reimbursable'],a['reason']),(10000,'ok'))
    def test_invalid_values(self):
        for amount in ['0','0.001','1e2','+1','-1','1,000','1.234','10000.01','NaN','Infinity','',None,1.5]:
            with self.subTest(amount=amount),self.assertRaises(ValueError): assess(row(amount=amount))
    def test_bad_dates_and_category(self):
        for date in ['2026-2-01','2026-02-30','2026-13-01','20261204','bad']:
            with self.subTest(date=date),self.assertRaises(ValueError):assess(row(date=date))
        with self.assertRaises(ValueError): assess(row(category='other'))
    def test_leap_date(self):
        self.assertEqual(assess(row(date='2024-02-29'))['date'],'2024-02-29')
    def test_normalization(self):
        original=row(id=' T1 ',employee=' Amy '); before=copy.deepcopy(original)
        d=assess(original); self.assertEqual((d['id'],d['employee']),('T1','Amy'));self.assertEqual(original,before)
        for item in [row(id='  '),row(employee=''),{}]:
            with self.assertRaises(ValueError):assess(item)
    def test_failed_does_not_claim_id(self):
        rs=[row(amount='bad'),row(),row(id=' T1 '),row(id='T2',amount='1')]
        before=copy.deepcopy(rs); d=build(rs);self.assertEqual(rs,before)
        self.assertEqual([x['id'] for x in d['accepted']],['T1','T2'])
        self.assertEqual([x['reason'] for x in d['rejected']],['invalid','duplicate'])
    def test_report(self):
        acc=build([row(id='A',amount='300'),row(id='B',employee='Bob',category='meal',amount='20'),row(id='C',category='lodging',amount='750')])['accepted']
        before=copy.deepcopy(acc);d=summarize(acc); self.assertEqual(acc,before)
        self.assertEqual(d,{'count':3,'requested':107000,'approved':72000,'by_employee':{'Amy':70000,'Bob':2000},'by_category':{'transport':20000,'meal':2000,'lodging':50000},'capped_count':2})
    def test_empty(self):
        self.assertEqual(build([]),{'accepted':[],'rejected':[]})
        self.assertEqual(summarize([]),{'count':0,'requested':0,'approved':0,'by_employee':{},'by_category':{},'capped_count':0})
if __name__=='__main__': unittest.main(verbosity=2)
