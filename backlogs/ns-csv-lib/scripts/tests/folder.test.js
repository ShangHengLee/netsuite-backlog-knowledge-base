const { loadModule } = require('./helpers/loadModule');

function setup(rowsFor) {
  const runSuiteQL = jest.fn((req) => ({ asMappedResults: () => rowsFor(req) }));
  const mod = loadModule({ 'N/query': { runSuiteQL } });
  mod._clearFolderCache();
  return { mod, runSuiteQL };
}

describe('getFolderId', () => {
  test('looks up the full path (segments joined by " : ") and returns the id', () => {
    const { mod, runSuiteQL } = setup(() => [{ id: 51 }]);
    expect(mod.getFolderId('/Reports/Archive/2026/Out')).toBe(51);
    expect(runSuiteQL).toHaveBeenCalledTimes(1);
    expect(runSuiteQL.mock.calls[0][0].params).toEqual(['Reports : Archive : 2026 : Out']);
    expect(runSuiteQL.mock.calls[0][0].query).toMatch(/mediaitemfolder/i);
  });
  test('ignores surrounding spaces and slashes', () => {
    const { mod, runSuiteQL } = setup(() => [{ id: 7 }]);
    expect(mod.getFolderId(' /SuiteScripts/Out/ ')).toBe(7);
    expect(runSuiteQL.mock.calls[0][0].params).toEqual(['SuiteScripts : Out']);
  });
  test('returns negative system folder ids unchanged', () => {
    const { mod } = setup(() => [{ id: -15 }]);
    expect(mod.getFolderId('/SuiteScripts')).toBe(-15);
  });
  test('returns null when nothing matches', () => {
    const { mod } = setup(() => []);
    expect(mod.getFolderId('/No/Such')).toBeNull();
  });
  test('empty path and "/" return null without querying', () => {
    const { mod, runSuiteQL } = setup(() => [{ id: 1 }]);
    expect(mod.getFolderId('')).toBeNull();
    expect(mod.getFolderId('/')).toBeNull();
    expect(runSuiteQL).not.toHaveBeenCalled();
  });
  test('caches hits but not misses', () => {
    let rows = [];
    const { mod, runSuiteQL } = setup(() => rows);
    expect(mod.getFolderId('/A')).toBeNull();
    rows = [{ id: 9 }];
    expect(mod.getFolderId('/A')).toBe(9);
    expect(mod.getFolderId('/A')).toBe(9);
    expect(runSuiteQL).toHaveBeenCalledTimes(2);
  });
});

describe('getFolderPath', () => {
  test('converts appfolder to a slash path', () => {
    const { mod, runSuiteQL } = setup(() => [{ appfolder: 'Reports : Archive : 2026 : Out' }]);
    expect(mod.getFolderPath(51)).toBe('/Reports/Archive/2026/Out');
    expect(runSuiteQL.mock.calls[0][0].params).toEqual([51]);
  });
  test('returns null for an unknown id', () => {
    const { mod } = setup(() => []);
    expect(mod.getFolderPath(999999)).toBeNull();
  });
  test('caches by id', () => {
    const { mod, runSuiteQL } = setup(() => [{ appfolder: 'A' }]);
    mod.getFolderPath(1);
    mod.getFolderPath(1);
    expect(runSuiteQL).toHaveBeenCalledTimes(1);
  });
});
