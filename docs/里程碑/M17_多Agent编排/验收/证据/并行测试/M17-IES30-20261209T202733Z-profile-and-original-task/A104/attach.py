from pathlib import Path
r=Path(__file__).resolve().parent
s=(r/'original-driver.snapshot').read_text()
s=s[:s.index("it('A070/A073 original rework")]
(r/'source/src/main/core/bots/a104-current-gate.private.test.ts').write_text(s+(r/'current-gate.ts').read_text())
