from pathlib import Path
r=Path(__file__).resolve().parent
source=r/'source/src/main/core/bots/plan-service.test.ts'
s=source.read_text()
common=s[:s.index("describe('DEV-03 dynamic")]+s[s.index('function deferredPlan('):s.index("describe('DEV-03B governed")]
(r/'source/src/main/core/bots/a027-artifact-evidence.private.test.ts').write_text(common+'\n'+(r/'receipt-witness.ts').read_text())
