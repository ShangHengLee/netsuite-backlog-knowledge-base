const { loadModule } = require('./helpers/loadModule');
const { buildWithLayout, parseLayout } = loadModule();

const col = (over) => ({ name: 'c', type: 'X', quote: false, digits: 10, ...over });

describe('buildWithLayout', () => {
  test('type X truncates to digits characters', () => {
    expect(buildWithLayout([['abcdef']], [col({ digits: 3 })])).toBe('abc');
  });
  test('type 9 applies toFixed when decimals is given', () => {
    expect(buildWithLayout([['1.5']], [col({ type: '9', decimals: 2 })])).toBe('1.50');
  });
  test('type 9 without decimals keeps the value as is', () => {
    expect(buildWithLayout([['1.5']], [col({ type: '9' })])).toBe('1.5');
  });
  test('type 9 keeps empty, null and undefined as empty', () => {
    const l = [col({ type: '9', decimals: 2 })];
    expect(buildWithLayout([[''], [null], [undefined]], l)).toBe('\r\n\r\n');
  });
  test('type 9 with a non-numeric value throws INVALID_NUMBER', () => {
    let err;
    try { buildWithLayout([['abc']], [col({ type: '9', decimals: 2 })]); } catch (e) { err = e; }
    expect(err && err.name).toBe('INVALID_NUMBER');
  });
  test('type D keeps the value as is', () => {
    expect(buildWithLayout([['2026-12-03']], [col({ type: 'D' })])).toBe('2026-12-03');
  });
  test('quote:true wraps and doubles quotes; quote:false leaves commas alone', () => {
    expect(buildWithLayout([['a"b']], [col({ quote: true })])).toBe('"a""b"');
    expect(buildWithLayout([['a,b']], [col({ quote: false })])).toBe('a,b');
  });
  test('a row shorter than the layout outputs only the shorter column count', () => {
    expect(buildWithLayout([['1']], [col(), col({ name: 'd' })])).toBe('1');
  });
  test('a row longer than the layout is cut to the layout length', () => {
    expect(buildWithLayout([['1', '2', '3']], [col(), col({ name: 'd' })])).toBe('1,2');
  });
  test('header:true writes every layout name first', () => {
    expect(buildWithLayout([['1', '2']], [col({ name: 'a' }), col({ name: 'b' })], { header: true }))
      .toBe('a,b\r\n1,2');
  });
});

describe('parseLayout', () => {
  const HEAD = 'name,type,quote,digits,decimals\r\n';
  test('parses columns and skips the header row', () => {
    expect(parseLayout(HEAD + 'id,9,F,10,2\r\nnote,X,T,20,')).toEqual([
      { name: 'id', type: '9', quote: false, digits: 10, decimals: 2 },
      { name: 'note', type: 'X', quote: true, digits: 20 },
    ]);
  });
  test.each([
    ['empty name', ',X,F,5,'],
    ['unknown type', 'a,Z,F,5,'],
    ['non-numeric digits', 'a,X,F,abc,'],
    ['too few fields', 'a,X,F'],
    ['non-numeric decimals', 'a,9,F,5,x'],
  ])('rejects %s with INVALID_CONFIG naming the line', (_label, line) => {
    let err;
    try { parseLayout(HEAD + line); } catch (e) { err = e; }
    expect(err && err.name).toBe('INVALID_CONFIG');
    expect(err.message).toMatch(/2/);
  });
});
