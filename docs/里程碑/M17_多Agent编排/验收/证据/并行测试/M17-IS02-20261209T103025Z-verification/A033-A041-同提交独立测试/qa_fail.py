from unittest import TestCase
from totals import invoice_total

class IndependentInvoiceQA(TestCase):
    # Synthetic frozen criterion for this negative fixture.
    def test_negative_price(self):
        with self.assertRaises(ValueError):
            invoice_total([-120], [1])
