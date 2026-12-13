import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const [root, source, action, cwd, observation] = process.argv.slice(2);
const load = path => import(pathToFileURL(join(source, path)).href);
const {
  assertCodexNoProjectSkills, assertCodexSkillDiscoveryReceipt,
  confirmCodexSkillDiscovery, freezeCodexSkillDiscovery, supportsCodexSkillOnlyDiscovery,
} = await load('src/main/core/agent/codex-skill-discovery.ts');
const {botSeedId} = await load('src/main/core/bots/seed-id.ts');
const expectation = join(root, 'frozen-expectation.json');
const selected = {
  id: botSeedId('official-method', 'code-review'),
  name: 'willyou-bot-code-review',
  sourcePath: join(root, 'library/current/SKILL.md'),
};
const attempt = operation => {
  try { return {accepted: true, receipt: operation()}; }
  catch (error) { return {accepted: false, reason: error.message}; }
};
if (action === 'freeze') {
  const result = freezeCodexSkillDiscovery([selected], {
    configured: [selected.id],
    references: [{name:selected.name, path:join(root, 'projection/code-review/SKILL.md')}],
    issues: [],
  });
  writeFileSync(expectation, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({current: supportsCodexSkillOnlyDiscovery('0.173.0'), older: supportsCodexSkillOnlyDiscovery('0.169.0')}));
} else {
  const frozen = JSON.parse(readFileSync(expectation, 'utf8'));
  const listed = JSON.parse(readFileSync(observation, 'utf8'));
  const exact = attempt(() => {
    const receipt = confirmCodexSkillDiscovery(frozen, cwd, listed);
    assertCodexSkillDiscoveryReceipt(frozen, cwd, receipt);
    return receipt;
  });
  const restricted = attempt(() => {
    assertCodexNoProjectSkills(cwd, listed);
    return confirmCodexSkillDiscovery(frozen, cwd, listed, true);
  });
  console.log(JSON.stringify({exact, restricted}));
}
