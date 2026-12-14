import test from 'node:test';
import assert from 'node:assert/strict';
import { parse } from '../dist/parser.js';

test('G2 keeps source spans after line comments', () => {
  for (const ending of ['\r', '\n', '\r\n', '\u2028', '\u2029']) {
    const locations = { expressions: new WeakMap(), durations: new WeakMap() };
    const source = '// heading' + ending + 'print(42)';
    const program = parse(source, locations);
    const expr = program.bootstrap[0].print;
    const { start, end } = locations.expressions.get(expr);
    assert.equal(source.slice(start, end), '42');
  }
});
