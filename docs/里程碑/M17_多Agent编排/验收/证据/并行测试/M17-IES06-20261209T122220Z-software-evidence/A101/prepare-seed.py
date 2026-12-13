from pathlib import Path
s=Path("evidence/original-private-fixture.test.ts").read_text().split("const box=process.env.WILLYOU_A040_CONTRACT_I_EVIDENCE;")[0]
s=s.replace("import { chmodSync,","import { cpSync,chmodSync,")
anchor="  const root=mkdtempSync(join(tmpdir(),'wy-plan-'));roots.push(root);"
assert s.count(anchor)==1
s=s.replace(anchor,"""  const fixtureExport=realpathSync(process.env.WILLYOU_A101_E_ROOT!);
  expect(fixtureExport).toBe('/private/tmp/willyou-a101-ui.rNsnSvPu');
  const root=join(fixtureExport,'fixture-data');
  expect(existsSync(root)).toBe(false);
  mkdirSync(root,{mode:0o700});""")
s+=Path("seed-test.ts").read_text()
Path("source/src/main/core/bots/a101-rules-app-seed.private.test.ts").write_text(s)
