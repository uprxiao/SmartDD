from pathlib import Path
root=Path(__file__).resolve().parent
p=root/'source/src/main/core/bots/plan-service.test.ts'
text=p.read_text()
needle="  it.each(['interrupted','canceled'] as const)('A040: targeted rework"
assert text.count(needle)==1
p.write_text(text.replace(needle,(root/'receipt-regression.ts').read_text()+'\n'+needle))
