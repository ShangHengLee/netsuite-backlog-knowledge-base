const { loadModule } = require('./helpers/loadModule');

const result = (cols, vals) => ({ columns: cols, getValue: (c) => vals[cols.indexOf(c)] });

function searchWith(pages, columns) {
  const runPaged = jest.fn(() => ({
    pageRanges: pages.map((_, index) => ({ index })),
    fetch: ({ index }) => ({ data: pages[index] }),
  }));
  return { runPaged, columns };
}

describe('rowsFromSearch', () => {
  const { rowsFromSearch } = loadModule();
  const c1 = { name: 'a', label: 'A' };
  const c2 = { name: 'b', label: null };

  test('concatenates all pages into rows (pageSize 1000)', () => {
    const s = searchWith([[result([c1, c2], ['1', '2'])], [result([c1, c2], ['3', '4'])]], [c1, c2]);
    expect(rowsFromSearch(s)).toEqual([['1', '2'], ['3', '4']]);
    expect(s.runPaged).toHaveBeenCalledWith({ pageSize: 1000 });
  });
  test("turns '- None -' into an empty string", () => {
    const s = searchWith([[result([c1], ['- None -'])]], [c1]);
    expect(rowsFromSearch(s)).toEqual([['']]);
  });
  test('header:true adds label (or name when no label) as the first row', () => {
    const s = searchWith([[result([c1, c2], ['1', '2'])]], [c1, c2]);
    expect(rowsFromSearch(s, { header: true })).toEqual([['A', 'b'], ['1', '2']]);
  });
  test('no results gives []', () => {
    expect(rowsFromSearch(searchWith([], [c1]))).toEqual([]);
  });
});

describe('rowsFromSuiteQL', () => {
  test('passes query and params through and collects values from every page', () => {
    const runSuiteQLPaged = jest.fn(() => ({
      pageRanges: [{ index: 0 }, { index: 1 }],
      fetch: ({ index }) => ({ data: { results: [{ values: [index, 'x'] }] } }),
    }));
    const { rowsFromSuiteQL } = loadModule({ 'N/query': { runSuiteQLPaged } });
    expect(rowsFromSuiteQL({ query: 'SELECT 1', params: [7] })).toEqual([[0, 'x'], [1, 'x']]);
    expect(runSuiteQLPaged).toHaveBeenCalledWith({ query: 'SELECT 1', params: [7], pageSize: 1000 });
  });
  test('no pages gives []', () => {
    const { rowsFromSuiteQL } = loadModule({ 'N/query': { runSuiteQLPaged: () => ({ pageRanges: [], fetch: () => null }) } });
    expect(rowsFromSuiteQL({ query: 'SELECT 1' })).toEqual([]);
  });
});
