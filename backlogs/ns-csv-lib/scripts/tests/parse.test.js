const { loadModule } = require('./helpers/loadModule');

describe('parse', () => {
  const load = () => {
    const log = { error: jest.fn(), debug: jest.fn(), audit: jest.fn() };
    return { mod: loadModule({ 'N/log': log }), log };
  };
  const { mod } = load();
  const { parse, build, parseToObjects } = mod;

  test('splits rows and fields', () => {
    expect(parse('a,b\r\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  test('handles quoted values with delimiter and doubled quotes', () => {
    expect(parse('"a,b","c""d"')).toEqual([['a,b', 'c"d']]);
  });
  test('keeps newlines inside quoted values', () => {
    expect(parse('"x\r\ny",z')).toEqual([['x\r\ny', 'z']]);
  });
  test('strips BOM and ignores the trailing newline', () => {
    expect(parse('﻿a,b\n')).toEqual([['a', 'b']]);
  });
  test('accepts CRLF, LF and CR row separators together', () => {
    expect(parse('a\nb\r\nc\rd')).toEqual([['a'], ['b'], ['c'], ['d']]);
  });
  test('keeps empty fields', () => {
    expect(parse('a,\n,b')).toEqual([['a', ''], ['', 'b']]);
  });
  test('skips empty lines by default, keeps them with skipEmptyLines:false', () => {
    expect(parse('a\n\nb')).toEqual([['a'], ['b']]);
    expect(parse('a\n\nb', { skipEmptyLines: false })).toEqual([['a'], [''], ['b']]);
  });
  test('empty input gives []', () => {
    expect(parse('')).toEqual([]);
  });
  test('honours a custom delimiter', () => {
    expect(parse('a\tb', { delimiter: '\t' })).toEqual([['a', 'b']]);
  });
  test('unterminated quote logs and throws CSV_UNTERMINATED_QUOTE', () => {
    const { mod: m, log } = load();
    let err;
    try { m.parse('"abc'); } catch (e) { err = e; }
    expect(err).toBeDefined();
    expect(err.name).toBe('CSV_UNTERMINATED_QUOTE');
    expect(log.error).toHaveBeenCalled();
  });
  test('round-trips build output, including spaces, newlines, commas and quotes', () => {
    const rows = [[' a ', 'b,c', 'd"e', 'f\r\ng'], ['', 'x', 'y', 'z']];
    expect(parse(build(rows))).toEqual(rows);
  });
});

describe('parseToObjects', () => {
  const { parseToObjects } = loadModule();
  test('uses the first row as keys', () => {
    expect(parseToObjects('k,v\r\na,1')).toEqual([{ k: 'a', v: '1' }]);
  });
  test('header only gives []', () => {
    expect(parseToObjects('k,v')).toEqual([]);
  });
  test('empty input gives []', () => {
    expect(parseToObjects('')).toEqual([]);
  });
});
