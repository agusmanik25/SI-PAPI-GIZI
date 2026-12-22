import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

// The existing npm test CI step also runs the real Python guard tests.
test('CI boundary: exact D1 provisioning only; negative security cases', () => {
  const script = fileURLToPath(new URL('../../.github/scripts/test-verify-main-boundary.py', import.meta.url));
  const result = spawnSync(process.env.PYTHON || 'python3', ['-B', script], {
    encoding: 'utf8', timeout: 30_000
  });
  assert.ifError(result.error);
  const output = stripVTControlCharacters(result.stderr + result.stdout);
  assert.equal(result.status, 0, output);
  assert.match(output, /^Ran 21 tests\b/m);
  assert.match(output, /^OK\r?$/m);
});
