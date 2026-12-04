/**
 * ns_csv - CSV helpers for NetSuite SuiteScript 2.1.
 *
 * @NApiVersion 2.1
 * @NModuleScope Public
 * @version 0.1.1
 */
define(['N/file', 'N/log', 'N/query'], function (file, log, query) {
  const VERSION = '0.1.1';

  /**
   * Escapes one CSV field. Quotes it when it contains the delimiter, a double
   * quote, CR or LF (or when forceQuote is set); doubles embedded quotes.
   * null/undefined become an empty string.
   * @param {*} value
   * @param {string} delimiter
   * @param {boolean} [forceQuote]
   * @returns {string}
   */
  function escapeField(value, delimiter, forceQuote) {
    const s = value === null || value === undefined ? '' : String(value);
    if (forceQuote || s.indexOf(delimiter) !== -1 || /["\r\n]/.test(s)) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  /**
   * Builds a CSV string from a 2-D array. No trailing newline is added.
   * @param {Array<Array<*>>} rows
   * @param {{header?: string[], delimiter?: string, eol?: string, quoteAll?: boolean, bom?: boolean}} [opts]
   * @returns {string}
   */
  function build(rows, opts) {
    const o = opts || {};
    const delimiter = o.delimiter === undefined ? ',' : o.delimiter;
    const eol = o.eol === undefined ? '\r\n' : o.eol;
    checkDelimiter(delimiter);
    const all = o.header ? [o.header].concat(rows) : rows;
    const text = all
      .map((row) => {
        // A one-cell row with an empty value must stay '""', not a blank line
        // (parse skips blank lines by default).
        if (row.length === 1 && (row[0] === null || row[0] === undefined || row[0] === '')) return '""';
        return row.map((v) => escapeField(v, delimiter, o.quoteAll)).join(delimiter);
      })
      .join(eol);
    return (o.bom ? '\uFEFF' : '') + text;
  }

  /**
   * Logs and throws an Error carrying a machine-readable name.
   * @param {string} name
   * @param {string} message
   */
  function fail(name, message) {
    log.error({ title: name, details: message });
    const err = new Error(message);
    err.name = name;
    throw err;
  }

  /**
   * Throws INVALID_CONFIG unless the delimiter is a single character that is
   * not a double quote, CR or LF.
   * @param {string} d
   */
  function checkDelimiter(d) {
    if (typeof d !== 'string' || d.length !== 1 || d === '"' || d === '\r' || d === '\n') {
      fail('INVALID_CONFIG', 'delimiter must be exactly one character other than ", CR or LF');
    }
  }

  /**
   * Parses CSV text into a 2-D array of strings (RFC 4180 style).
   * Handles quoted values, doubled quotes, newlines inside quotes, BOM and
   * CRLF/LF/CR row separators. Throws CSV_UNTERMINATED_QUOTE on a missing
   * closing quote.
   * @param {string} text
   * @param {{delimiter?: string, skipEmptyLines?: boolean}} [opts]
   * @returns {string[][]}
   */
  function parse(text, opts) {
    const o = opts || {};
    const delimiter = o.delimiter === undefined ? ',' : o.delimiter;
    const skipEmpty = o.skipEmptyLines === undefined ? true : o.skipEmptyLines;
    checkDelimiter(delimiter);
    const src = String(text === null || text === undefined ? '' : text).replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let value = '';
    let inQuotes = false;
    let afterQuote = false; // just closed a quoted value: only a delimiter or a line break may follow
    let rowHasContent = false;

    function endRow() {
      row.push(value);
      const isEmptyLine = row.length === 1 && row[0] === '' && !rowHasContent;
      if (!(isEmptyLine && skipEmpty)) rows.push(row);
      row = [];
      value = '';
      rowHasContent = false;
      afterQuote = false;
    }

    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') { value += '"'; i++; } else { inQuotes = false; afterQuote = true; }
        } else {
          value += ch;
        }
      } else if (afterQuote && ch !== delimiter && ch !== '\r' && ch !== '\n') {
        fail('CSV_MALFORMED', 'Unexpected character after a closing quote near row ' + (rows.length + 1));
      } else if (ch === '"' && value === '') {
        inQuotes = true;
        rowHasContent = true;
      } else if (ch === delimiter) {
        row.push(value);
        value = '';
        rowHasContent = true;
        afterQuote = false;
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && src[i + 1] === '\n') i++;
        endRow();
      } else {
        value += ch;
        rowHasContent = true;
      }
    }
    if (inQuotes) fail('CSV_UNTERMINATED_QUOTE', 'CSV has an unterminated quoted value');
    if (value !== '' || row.length > 0 || rowHasContent) endRow();
    return rows;
  }

  /**
   * Parses CSV text, using the first row as property names.
   * @param {string} text
   * @param {Object} [opts] same as parse
   * @returns {Object[]}
   */
  function parseToObjects(text, opts) {
    const rows = parse(text, opts);
    if (rows.length < 2) return [];
    const keys = rows[0];
    keys.forEach((k, i) => {
      if (keys.indexOf(k) !== i) fail('CSV_MALFORMED', 'Duplicate header name "' + k + '"');
    });
    return rows.slice(1).map((r, idx) => {
      if (r.length > keys.length) {
        fail('CSV_MALFORMED', 'Row ' + (idx + 2) + ' has ' + r.length + ' cells but the header has ' + keys.length);
      }
      const obj = {};
      keys.forEach((k, i) => {
        // defineProperty so a header named "__proto__" becomes a normal own property
        Object.defineProperty(obj, k, { value: r[i] === undefined ? '' : r[i], enumerable: true, writable: true, configurable: true });
      });
      return obj;
    });
  }

  /**
   * Formats one value according to a layout column.
   * @param {*} value
   * @param {{name: string, type: string, quote: boolean, digits: number, decimals?: number}} col
   * @returns {string} the value before delimiter escaping/quoting
   */
  function formatByLayout(value, col) {
    const s = value === null || value === undefined ? '' : String(value);
    if (col.type === 'X') return s.substring(0, col.digits);
    if (col.type === '9') {
      if (s.trim() === '') return '';
      const n = Number(s);
      if (!/^\s*[-+]?(\d+\.?\d*|\.\d+)\s*$/.test(s)) fail('INVALID_NUMBER', 'Column "' + col.name + '" expects a number but got "' + s + '"');
      return col.decimals !== undefined && col.decimals >= 0 ? n.toFixed(col.decimals) : s;
    }
    return s;
  }

  /**
   * Builds a CSV string following a column layout (type X text truncated to
   * digits, type 9 numbers with fixed decimals, type D dates as is). Only
   * columns with quote:true are quoted (with doubled embedded quotes); other
   * columns are NOT escaped. A row is cut to the shorter of row and layout.
   * @param {Array<Array<*>>} rows
   * @param {Array<{name: string, type: 'X'|'9'|'D', quote: boolean, digits: number, decimals?: number}>} layout
   * @param {{header?: boolean, delimiter?: string, eol?: string}} [opts]
   * @returns {string}
   */
  function buildWithLayout(rows, layout, opts) {
    const o = opts || {};
    const delimiter = o.delimiter === undefined ? ',' : o.delimiter;
    const eol = o.eol === undefined ? '\r\n' : o.eol;
    checkDelimiter(delimiter);
    const lines = rows.map((row) => {
      const count = Math.min(layout.length, row.length);
      const out = [];
      for (let i = 0; i < count; i++) {
        const text = formatByLayout(row[i], layout[i]);
        out.push(layout[i].quote ? '"' + text.replace(/"/g, '""') + '"' : text);
      }
      return out.join(delimiter);
    });
    if (o.header) {
      lines.unshift(layout.map((c) => escapeField(c.name, delimiter, false)).join(delimiter));
    }
    return lines.join(eol);
  }

  /**
   * Parses a layout definition CSV: name, type (X|D|9), quote (T/F), digits,
   * decimals (optional). The first row is a header and is skipped. A blank
   * decimals cell means "no fixed decimals". Throws INVALID_CONFIG.
   * @param {string} text
   * @returns {Array<{name: string, type: string, quote: boolean, digits: number, decimals?: number}>}
   */
  function parseLayout(text) {
    const rows = parse(text);
    return rows.slice(1).map((r, idx) => {
      const line = idx + 2;
      if (r.length < 4) fail('INVALID_CONFIG', 'Layout line ' + line + ': expected at least 4 fields');
      if (r[0] === '') fail('INVALID_CONFIG', 'Layout line ' + line + ': column name is empty');
      if (['X', 'D', '9'].indexOf(r[1]) === -1) fail('INVALID_CONFIG', 'Layout line ' + line + ': type must be X, D or 9');
      const flag = r[2].trim().toUpperCase();
      if (['T', 'F', ''].indexOf(flag) === -1) fail('INVALID_CONFIG', 'Layout line ' + line + ': quote flag must be T or F');
      const digits = r[3].trim() === '' ? NaN : Number(r[3]);
      if (!Number.isInteger(digits) || digits < 0) fail('INVALID_CONFIG', 'Layout line ' + line + ': digits must be an integer >= 0');
      const col = { name: r[0], type: r[1], quote: flag === 'T', digits: digits };
      if (r[4] !== undefined && r[4] !== '') {
        const decimals = Number(r[4]);
        if (!Number.isInteger(decimals) || decimals < 0 || decimals > 100) fail('INVALID_CONFIG', 'Layout line ' + line + ': decimals must be an integer from 0 to 100');
        col.decimals = decimals;
      }
      return col;
    });
  }

  const PATH_SEPARATOR = ' : ';
  const folderIdCache = new Map();
  const folderPathCache = new Map();

  /** Clears the in-memory folder lookup caches (mainly for tests). */
  function _clearFolderCache() {
    folderIdCache.clear();
    folderPathCache.clear();
  }

  /**
   * Resolves a File Cabinet folder path (e.g. "/SuiteScripts/Out") to its
   * internal id with a single SuiteQL query on mediaitemfolder.appfolder.
   * Surrounding spaces and slashes are ignored. Returns null when the folder
   * does not exist (never throws for "not found"). Hits are cached for the
   * life of the script run; misses are not.
   * @param {string} path
   * @returns {number|null}
   * Governance: 10 units per uncached lookup (one SuiteQL query).
   */
  function getFolderId(path) {
    const trimmed = String(path === null || path === undefined ? '' : path).trim().replace(/^\/+|\/+$/g, '');
    if (trimmed === '') return null;
    const appfolder = trimmed.split('/').join(PATH_SEPARATOR);
    if (folderIdCache.has(appfolder)) return folderIdCache.get(appfolder);
    const rows = query.runSuiteQL({
      query: 'SELECT id FROM mediaitemfolder WHERE appfolder = ?',
      params: [appfolder],
    }).asMappedResults();
    if (!rows.length) return null;
    const id = Number(rows[0].id);
    folderIdCache.set(appfolder, id);
    return id;
  }

  /**
   * Returns the slash-separated path of a folder (e.g. "/Reports/Out"), or null
   * when the id is unknown. Cached per id.
   * @param {number} folderId
   * @returns {string|null}
   * Governance: 10 units per uncached lookup (one SuiteQL query).
   */
  function getFolderPath(folderId) {
    if (folderPathCache.has(folderId)) return folderPathCache.get(folderId);
    const rows = query.runSuiteQL({
      query: 'SELECT appfolder FROM mediaitemfolder WHERE id = ?',
      params: [folderId],
    }).asMappedResults();
    if (!rows.length) return null;
    const result = '/' + String(rows[0].appfolder).split(PATH_SEPARATOR).join('/');
    folderPathCache.set(folderId, result);
    return result;
  }

  /**
   * Saves CSV text to the File Cabinet as a CSV file.
   * The folder is given by folderId (internal id, wins) or folderPath
   * (resolved with getFolderId). The encoding is a name from N/file's
   * Encoding enum (default UTF_8; falls back to UTF8 if that is the enum's
   * name). Throws INVALID_ENCODING or FOLDER_NOT_FOUND.
   * @param {{contents: string, fileName: string, folderId?: number, folderPath?: string, encoding?: string}} p
   * @returns {number} internal id of the saved file
   * Governance: file.create + save is roughly 20 units (+10 for a path lookup).
   */
  function save(p) {
    const names = Object.keys(file.Encoding);
    const encoding = p.encoding || (names.indexOf('UTF_8') !== -1 ? 'UTF_8' : 'UTF8');
    if (names.indexOf(encoding) === -1) {
      fail('INVALID_ENCODING', 'Unknown encoding "' + encoding + '". Use one of: ' + names.join(', '));
    }
    if (typeof p.contents === 'string' && p.contents.charCodeAt(0) === 0xFEFF && encoding !== 'UTF_8' && encoding !== 'UTF8') {
      fail('INVALID_CONFIG', 'A BOM (bom:true) is only valid with UTF_8; with ' + encoding + ' it is written as "?"');
    }
    let folder = p.folderId;
    if (folder === undefined || folder === null) {
      folder = p.folderPath ? getFolderId(p.folderPath) : null;
    }
    if (folder === undefined || folder === null) {
      fail('FOLDER_NOT_FOUND', p.folderPath ? 'Folder not found: ' + p.folderPath : 'No folderId or folderPath given');
    }
    return file.create({
      name: p.fileName,
      fileType: file.Type.CSV,
      contents: p.contents,
      folder: Number(folder),
      encoding: file.Encoding[encoding],
    }).save();
  }

  /**
   * Reads a File Cabinet file and parses it as CSV.
   * @param {number} fileId
   * @param {{delimiter?: string, skipEmptyLines?: boolean}} [opts] passed to parse
   * @returns {string[][]}
   * Governance: file.load is roughly 10 units.
   */
  function load(fileId, opts) {
    return parse(file.load({ id: fileId }).getContents(), opts);
  }

  /**
   * Reads a layout definition file (see parseLayout) from the File Cabinet.
   * @param {number} fileId
   * @returns {Array<Object>} layout
   */
  function loadLayout(fileId) {
    return parseLayout(file.load({ id: fileId }).getContents());
  }

  /**
   * Fetches every row of a saved search (runPaged, 1,000 per page) as a 2-D
   * array. The value '- None -' becomes an empty string.
   * @param {Object} searchObj search.Search
   * @param {{header?: boolean}} [opts] header:true adds column labels (or names) as the first row
   * @returns {string[][]}
   * Governance: runPaged + one fetch per page (about 5 units per page).
   */
  function rowsFromSearch(searchObj, opts) {
    const o = opts || {};
    const rows = [];
    if (o.header) rows.push(searchObj.columns.map((c) => (c.label === null || c.label === undefined ? c.name : c.label)));
    const paged = searchObj.runPaged({ pageSize: 1000 });
    paged.pageRanges.forEach((range) => {
      paged.fetch({ index: range.index }).data.forEach((result) => {
        rows.push(result.columns.map((c) => {
          const v = result.getValue(c);
          return v === '- None -' ? '' : v;
        }));
      });
    });
    return rows;
  }

  /**
   * Runs a SuiteQL query (1,000 rows per page) and returns every row's values.
   * @param {{query: string, params?: Array<*>}} q
   * @returns {Array<Array<*>>}
   * Governance: 10 units per page.
   */
  function rowsFromSuiteQL(q) {
    const paged = query.runSuiteQLPaged({ query: q.query, params: q.params, pageSize: 1000 });
    const rows = [];
    paged.pageRanges.forEach((range) => {
      paged.fetch({ index: range.index }).data.results.forEach((r) => rows.push(r.values));
    });
    return rows;
  }

  return {
    VERSION: VERSION,
    build: build,
    parse: parse,
    parseToObjects: parseToObjects,
    buildWithLayout: buildWithLayout,
    parseLayout: parseLayout,
    getFolderId: getFolderId,
    getFolderPath: getFolderPath,
    save: save,
    load: load,
    loadLayout: loadLayout,
    rowsFromSearch: rowsFromSearch,
    rowsFromSuiteQL: rowsFromSuiteQL,
    _clearFolderCache: _clearFolderCache,
  };
});
