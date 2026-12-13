from pathlib import Path
frozen=Path('/private/tmp/willyou-a027-git-source.7wgseCP4/regression-source')
relative=Path('src/main/core/agent/delegation-service.test.ts')
data=(frozen/relative).read_text().replace("import { lstatSync,","import { cpSync, renameSync, lstatSync,",1)
(Path('source')/relative).write_text(data+'\n'+Path('drift-fixture.ts').read_text())
