const { loadModule } = require('./helpers/loadModule');

function setup() {
  const log = { error: jest.fn(), debug: jest.fn(), audit: jest.fn() };
  return { mod: loadModule({ 'N/log': log }), log };
}
const errOf = (fn) => { try { fn(); } catch (e) { return e; } return undefined; };

describe('parse rejects text after a closing quote (CSV_MALFORMED)', () => {
  test.each([
    ['letters right after the closing quote', '"ab"cd,e'],
    ['a space after the closing quote', '"a" ,b'],
    ['a stray quote after the closing quote', '"a"b"c'],
  ])('%s', (_l, text) => {
    const { mod, log } = setup();
    const e = errOf(() => mod.parse(text));
    expect(e && e.name).toBe('CSV_MALFORMED');
    expect(log.error).toHaveBeenCalled();
  });
  test('valid quoted fields still parse', () => {
    const { mod } = setup();
    expect(mod.parse('"a",b')).toEqual([['a', 'b']]);
    expect(mod.parse('"a"\r\n"b"')).toEqual([['a'], ['b']]);
    expect(mod.parse('"a""b",c')).toEqual([['a"b', 'c']]);
    expect(mod.parse('a"b,c')).toEqual([['a"b', 'c']]);
    expect(mod.parse('x,"a"')).toEqual([['x', 'a']]);
  });
});

describe('parseToObjects does not lose data silently', () => {
  test('a row with more cells than the header throws CSV_MALFORMED naming the row', () => {
    const { mod, log } = setup();
    const e = errOf(() => mod.parseToObjects('k,v\n1,2,3'));
    expect(e && e.name).toBe('CSV_MALFORMED');
    expect(e.message).toMatch(/2/);
    expect(log.error).toHaveBeenCalled();
  });
  test('duplicate header names throw CSV_MALFORMED', () => {
    const { mod } = setup();
    expect((errOf(() => mod.parseToObjects('k,k\n1,2')) || {}).name).toBe('CSV_MALFORMED');
  });
  test('a header named __proto__ becomes a normal own property', () => {
    const { mod } = setup();
    const [o] = mod.parseToObjects('__proto__,v\n1,2');
    expect(Object.keys(o)).toEqual(['__proto__', 'v']);
    expect(Object.getOwnPropertyDescriptor(o, '__proto__').value).toBe('1');
    expect(o.v).toBe('2');
  });
  test('a short row is padded with empty strings', () => {
    const { mod } = setup();
    expect(mod.parseToObjects('k,v\n1')).toEqual([{ k: '1', v: '' }]);
  });
});
