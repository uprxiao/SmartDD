import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  assessSoftwareVerificationCases,
  nodeVerificationCasesSchema,
  softwareVerificationCaseResultSchema,
} from './software-test-runner';

const expected = nodeVerificationCasesSchema.parse([
  { id: 'startup', args: [], stdin: '', expectedStdout: '已启动\n', expectedStderr: '日志\n', expectedExitCode: 0 },
  { id: 'empty', args: [], stdin: '', expectedStdout: '', expectedExitCode: 0 },
]);

function observed(test: typeof expected[number]) {
  const stdout = Buffer.from(test.expectedStdout);
  const stderr = Buffer.from(test.expectedStderr);
  return softwareVerificationCaseResultSchema.parse({
    id: test.id,
    exitCode: test.expectedExitCode,
    status: 'pass',
    stdout: stdout.toString('base64'),
    stderr: stderr.toString('base64'),
    stdoutDigest: createHash('sha256').update(stdout).digest('hex'),
    stderrDigest: createHash('sha256').update(stderr).digest('hex'),
  });
}

describe('M17-A107 retained software verification cases', () => {
  const [startup, empty] = expected.map(observed);

  it('checks the captured multibyte and empty output for the exact completed case set', () => {
    expect(assessSoftwareVerificationCases([startup, empty], expected, true)).toBe('pass');
    expect(assessSoftwareVerificationCases([
      { ...startup, exitCode: 1, status: 'fail' }, empty,
    ], expected, true)).toBe('fail');
    expect(assessSoftwareVerificationCases([
      { ...startup, status: 'unknown', exitCode: null },
    ], expected, false)).toBe('unknown');
  });

  it.each(['stdoutDigest', 'stderrDigest'] as const)('rejects a mismatched %s', (field) => {
    const wrongDigest = createHash('sha256').update('unrelated capture').digest('hex');
    expect(() => assessSoftwareVerificationCases([
      { ...startup, [field]: wrongDigest }, empty,
    ], expected, true)).toThrow('输出编码或摘要不符');
  });

  it('rejects an invalid output encoding even in an incomplete capture', () => {
    expect(() => assessSoftwareVerificationCases([
      { ...startup, status: 'unknown', stdout: startup.stdout.slice(0, -1) },
    ], expected, false)).toThrow('输出编码或摘要不符');
  });

  it('rejects inconsistent status, completeness, and case order', () => {
    expect(() => assessSoftwareVerificationCases([
      { ...startup, status: 'fail' }, empty,
    ], expected, true)).toThrow('状态与实际输出不符');
    expect(() => assessSoftwareVerificationCases([startup], expected, true)).toThrow('缺完整用例结果');
    expect(() => assessSoftwareVerificationCases([empty, startup], expected, true)).toThrow('用例与冻结配方不符');
  });
});
