const { loadModule } = require('./helpers/loadModule');
const csv = loadModule();
const errName = (fn) => { try { fn(); } catch (e) { return e.name; } return undefined; };
const col = (over) => ({ name: 'c', type: 'X', quote: false, digits: 10, ...over });

describe('single-column rows with an empty value survive build -> parse', () => {
  test('blank value in a single-column CSV is kept', () => {
    expect(csv.parse(csv.build([['a'], [''], ['b']]))).toEqual([['a'], [''], ['b']]);
  });
  test('null in a single-column row is written as an empty quoted cell', () => {
    expect(csv.build([[null]])).toBe('""');
    expect(csv.parse(csv.build([[null]]))).toEqual([['']]);
  });
  test('parseToObjects keeps a record whose only value is empty', () => {
    expect(csv.parseToObjects(csv.build([['x'], ['']], { header: ['h'] }))).toEqual([{ h: 'x' }, { h: '' }]);
  });
});

describe('delimiter must be exactly one character other than quote, CR or LF', () => {
  test.each(['::', '', '"', '\n', '\r'])('build rejects %j', (d) => {
    expect(errName(() => csv.build([['a', 'b']], { delimiter: d }))).toBe('INVALID_CONFIG');
  });
  test.each(['::', '', '"', '\n'])('parse rejects %j', (d) => {
    expect(errName(() => csv.parse('a,b', { delimiter: d }))).toBe('INVALID_CONFIG');
  });
  test('buildWithLayout rejects a multi-character delimiter', () => {
    expect(errName(() => csv.buildWithLayout([['a']], [col()], { delimiter: '::' }))).toBe('INVALID_CONFIG');
  });
});

describe('parseLayout validates every field', () => {
  const HEAD = 'name,type,quote,digits,decimals\r\n';
  test.each([
    ['quote flag typo', 'n,X,Y,3,'],
    ['quote flag TRUE', 'n,X,TRUE,3,'],
    ['negative digits', 'n,X,F,-3,'],
    ['fractional digits', 'n,X,F,2.5,'],
    ['negative decimals', 'n,9,F,5,-1'],
    ['decimals above 100', 'n,9,F,5,101'],
    ['fractional decimals', 'n,9,F,5,1.5'],
  ])('rejects %s', (_l, line) => {
    expect(errName(() => csv.parseLayout(HEAD + line))).toBe('INVALID_CONFIG');
  });
  test('accepts T/F in either case and a blank flag as false', () => {
    const l = csv.parseLayout(HEAD + 'a,X,t,3,\r\nb,X,F,3,\r\nc,X,,3,');
    expect(l.map((c) => c.quote)).toEqual([true, false, false]);
  });
});

describe('type 9 accepts only plain decimal numbers', () => {
  test.each(['Infinity', '0x1A', '1e3', '0b1', '1,234'])('rejects %j', (v) => {
    expect(errName(() => csv.buildWithLayout([[v]], [col({ type: '9' })]))).toBe('INVALID_NUMBER');
  });
  test.each(['12', '-3.5', '+0.25', '.5', ' 7 '])('accepts %j', (v) => {
    expect(errName(() => csv.buildWithLayout([[v]], [col({ type: '9' })]))).toBeUndefined();
  });
});
