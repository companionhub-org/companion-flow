import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../dist/index.js';

test('line comments end at the next line, including CR-only files', () => {
  const expected = parse('print("// text")');
  for (const newline of ['\n', '\r\n', '\r', '\u2028', '\u2029']) {
    assert.deepEqual(parse('// heading' + newline + 'print("// text")'), expected);
  }
});

test('comment scanning preserves diagnostic offsets', () => {
  assert.throws(() => parse('// h\r@'), /offset 5$/);
});
