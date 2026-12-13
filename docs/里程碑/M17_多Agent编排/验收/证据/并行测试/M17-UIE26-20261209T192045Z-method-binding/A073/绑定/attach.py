from pathlib import Path
root=Path(__file__).resolve().parent
old=(root/'original-driver.snapshot').read_text()
check=old.index("it('A070/A073 original rework")
(root/'source/src/main/core/bots/a073-binding-step3.test.ts').write_text(old[:check]+(root/'binding-step3.ts').read_text())
