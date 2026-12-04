const { loadModule } = require('./helpers/loadModule');

function setup({ folderRows = [], contents = '' } = {}) {
  const save = jest.fn(() => 99);
  const create = jest.fn(() => ({ save }));
  const load = jest.fn(() => ({ getContents: () => contents }));
  const fileMock = { create, load, Type: { CSV: 'CSV' }, Encoding: { UTF_8: 'UTF_8', SHIFT_JIS: 'SHIFT_JIS' } };
  const runSuiteQL = jest.fn(() => ({ asMappedResults: () => folderRows }));
  const log = { error: jest.fn(), debug: jest.fn(), audit: jest.fn() };
  const mod = loadModule({ 'N/file': fileMock, 'N/query': { runSuiteQL }, 'N/log': log });
  mod._clearFolderCache();
  return { mod, create, load, log, runSuiteQL };
}
const errName = (fn) => { try { fn(); } catch (e) { return e.name; } return undefined; };

describe('save', () => {
  test('creates a UTF-8 CSV in the given folder and returns the file id', () => {
    const { mod, create } = setup();
    expect(mod.save({ contents: 'a', fileName: 'x.csv', folderId: 5 })).toBe(99);
    expect(create).toHaveBeenCalledWith({ name: 'x.csv', fileType: 'CSV', contents: 'a', folder: 5, encoding: 'UTF_8' });
  });
  test('passes SHIFT_JIS through', () => {
    const { mod, create } = setup();
    mod.save({ contents: 'a', fileName: 'x.csv', folderId: 5, encoding: 'SHIFT_JIS' });
    expect(create.mock.calls[0][0].encoding).toBe('SHIFT_JIS');
  });
  test('rejects an unknown encoding with INVALID_ENCODING', () => {
    const { mod } = setup();
    expect(errName(() => mod.save({ contents: 'a', fileName: 'x.csv', folderId: 5, encoding: 'EBCDIC' }))).toBe('INVALID_ENCODING');
  });
  test('resolves folderPath through getFolderId', () => {
    const { mod, create } = setup({ folderRows: [{ id: 51 }] });
    mod.save({ contents: 'a', fileName: 'x.csv', folderPath: '/Reports/Out' });
    expect(create.mock.calls[0][0].folder).toBe(51);
  });
  test('folderId wins when both are given', () => {
    const { mod, create, runSuiteQL } = setup({ folderRows: [{ id: 51 }] });
    mod.save({ contents: 'a', fileName: 'x.csv', folderId: 5, folderPath: '/Reports/Out' });
    expect(create.mock.calls[0][0].folder).toBe(5);
    expect(runSuiteQL).not.toHaveBeenCalled();
  });
  test('no folder, or an unresolvable path, logs and throws FOLDER_NOT_FOUND', () => {
    const a = setup();
    expect(errName(() => a.mod.save({ contents: 'a', fileName: 'x.csv' }))).toBe('FOLDER_NOT_FOUND');
    expect(a.log.error).toHaveBeenCalled();
    const b = setup({ folderRows: [] });
    expect(errName(() => b.mod.save({ contents: 'a', fileName: 'x.csv', folderPath: '/No/Such' }))).toBe('FOLDER_NOT_FOUND');
  });
});

describe('load and loadLayout', () => {
  test('load parses the file contents', () => {
    const { mod, load } = setup({ contents: 'a,b\r\n1,2' });
    expect(mod.load(7)).toEqual([['a', 'b'], ['1', '2']]);
    expect(load).toHaveBeenCalledWith({ id: 7 });
  });
  test('load passes parse options through', () => {
    const { mod } = setup({ contents: 'a;b' });
    expect(mod.load(7, { delimiter: ';' })).toEqual([['a', 'b']]);
  });
  test('loadLayout returns a layout', () => {
    const { mod } = setup({ contents: 'name,type,quote,digits,decimals\r\nid,9,F,10,2' });
    expect(mod.loadLayout(8)).toEqual([{ name: 'id', type: '9', quote: false, digits: 10, decimals: 2 }]);
  });
});

describe('BOM is only valid with UTF_8 (verified in NetSuite: BOM + SHIFT_JIS turns U+FEFF into "?")', () => {
  test('save rejects contents starting with a BOM when the encoding is not UTF_8', () => {
    const { mod, create } = setup();
    expect(errName(() => mod.save({ contents: '﻿a', fileName: 'x.csv', folderId: 5, encoding: 'SHIFT_JIS' }))).toBe('INVALID_CONFIG');
    expect(create).not.toHaveBeenCalled();
  });
  test('save accepts a BOM with UTF_8 (explicit or default)', () => {
    const { mod, create } = setup();
    mod.save({ contents: '﻿a', fileName: 'x.csv', folderId: 5 });
    mod.save({ contents: '﻿a', fileName: 'y.csv', folderId: 5, encoding: 'UTF_8' });
    expect(create).toHaveBeenCalledTimes(2);
  });
});
