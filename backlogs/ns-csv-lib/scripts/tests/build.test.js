const { loadModule } = require('./helpers/loadModule');
const { build } = loadModule();

describe('build', () => {
  test('joins rows with comma and CRLF, no trailing newline', () => {
    expect(build([['a', 'b'], ['1', '2']])).toBe('a,b\r\n1,2');
  });
  test('quotes values containing delimiter, quote or newline and doubles quotes', () => {
    expect(build([['a,b', 'c"d', 'e\nf']])).toBe('"a,b","c""d","e\nf"');
  });
  test('prepends a header row', () => {
    expect(build([['x']], { header: ['h'] })).toBe('h\r\nx');
  });
  test('renders null and undefined as empty', () => {
    expect(build([['x', null, undefined]])).toBe('x,,');
  });
  test('quoteAll quotes every value', () => {
    expect(build([['x']], { quoteAll: true })).toBe('"x"');
  });
  test('bom prepends U+FEFF', () => {
    expect(build([['x']], { bom: true })).toBe('﻿x');
  });
  test('custom delimiter and eol', () => {
    expect(build([['x', 'y']], { delimiter: '\t', eol: '\n' })).toBe('x\ty');
  });
  test('empty rows give an empty string', () => {
    expect(build([])).toBe('');
  });
});
