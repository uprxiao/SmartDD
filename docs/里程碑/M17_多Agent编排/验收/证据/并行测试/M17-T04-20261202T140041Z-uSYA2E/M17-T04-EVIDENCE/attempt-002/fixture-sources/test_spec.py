import pathlib,tempfile,unittest
from widget import Store
class Cases(unittest.TestCase):
    def setUp(self):
        self.dir=tempfile.TemporaryDirectory(dir=self.tmp)
        self.addCleanup(self.dir.cleanup)
        self.p=pathlib.Path(self.dir.name)/"value.json"
    def test_startup(self): self.assertEqual(Store(self.p).value,0)
    def test_add(self): self.assertEqual(Store(self.p).add(3),3)
    def test_negative(self):
        with self.assertRaises(ValueError): Store(self.p).add(-1)
        self.assertFalse(self.p.exists())
    def test_reopen(self):
        Store(self.p).add(7)
        self.assertEqual(Store(self.p).value,7)
    def test_cleanup(self):
        if self.skip: self.skipTest("fixture optional-data switch")
        s=Store(self.p)
        s.add(1)
        s.cleanup()
        self.assertFalse(self.p.exists())
