from unittest import TestCase
from totals import invoice_total

class IndependentInvoiceQA(TestCase):
    def test_empty_order(self):
        self.assertEqual(invoice_total([], []), 0)

    def test_zero_quantity(self):
        self.assertEqual(invoice_total([120, 30], [0, 2]), 60)
