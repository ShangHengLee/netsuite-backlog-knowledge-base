/**
 * Sandbox verification for ns_csv.js (NOT for production).
 *
 * Deploy this file and ns_csv.js into the same File Cabinet folder
 * (/SuiteScripts/ns-csv-verify) as a Scheduled Script. When it runs it writes
 * a JSON report named report.json into that folder.
 *
 * @NApiVersion 2.1
 * @NScriptType ScheduledScript
 */
define(['N/file', 'N/search', 'N/runtime', 'N/log', './ns_csv'], function (file, search, runtime, log, csv) {
  const FOLDER = '/SuiteScripts/ns-csv-verify';
  const SAMPLE = [['id', 'name'], ['1', 'ASCII only'], ['2', '日本語のテスト']];

  function attempt(fn) {
    try {
      return { ok: true, value: fn() };
    } catch (e) {
      return { ok: false, error: (e && e.name ? e.name : 'Error') + ': ' + (e && e.message ? e.message : String(e)) };
    }
  }

  function roundTrip(label, text, encoding) {
    return attempt(function () {
      const params = { contents: text, fileName: 'verify_' + label + '.csv', folderPath: FOLDER };
      if (encoding) params.encoding = encoding;
      const id = csv.save(params);
      const f = file.load({ id: id });
      const back = f.getContents();
      return {
        fileId: id,
        sizeBytes: f.size,
        textChars: text.length,
        sameAsWritten: back === text,
        firstCodeUnitsWritten: Array.from(text.slice(0, 4)).map(function (c) { return c.charCodeAt(0).toString(16); }),
        firstCodeUnitsRead: Array.from(back.slice(0, 4)).map(function (c) { return c.charCodeAt(0).toString(16); }),
        parsedBack: csv.parse(back),
      };
    });
  }

  function execute() {
    const report = { version: csv.VERSION, encodingNames: Object.keys(file.Encoding) };
    report.folderId = attempt(function () { return csv.getFolderId(FOLDER); });
    report.folderPathBack = attempt(function () { return csv.getFolderPath(report.folderId.value); });
    report.folderLookupCaseInsensitive = attempt(function () { return csv.getFolderId(FOLDER.toUpperCase()); });
    report.folderMissing = attempt(function () { return csv.getFolderId('/SuiteScripts/ns-csv-verify/no-such'); });
    report.utf8 = roundTrip('utf8', csv.build(SAMPLE), undefined);
    report.utf8Bom = roundTrip('utf8_bom', csv.build(SAMPLE, { bom: true }), undefined);
    report.sjis = roundTrip('sjis', csv.build(SAMPLE), 'SHIFT_JIS');
    report.sjisBom = roundTrip('sjis_bom', csv.build(SAMPLE, { bom: true }), 'SHIFT_JIS');
    report.badEncoding = attempt(function () { return csv.save({ contents: 'a', fileName: 'x.csv', folderPath: FOLDER, encoding: 'EBCDIC' }); });
    report.emptyContents = attempt(function () { return csv.save({ contents: '', fileName: 'verify_empty.csv', folderPath: FOLDER }); });
    report.overwriteSameName = attempt(function () {
      const a = csv.save({ contents: 'a', fileName: 'verify_same.csv', folderPath: FOLDER });
      const b = csv.save({ contents: 'b', fileName: 'verify_same.csv', folderPath: FOLDER });
      return { first: a, second: b, contentNow: file.load({ id: b }).getContents() };
    });
    report.rowsFromSuiteQL = attempt(function () {
      return csv.rowsFromSuiteQL({ query: 'SELECT id, name FROM mediaitemfolder WHERE ROWNUM <= 3', params: [] });
    });
    report.rowsFromSearch = attempt(function () {
      const s = search.create({ type: 'folder', columns: ['name'] });
      return csv.rowsFromSearch(s, { header: true }).slice(0, 4);
    });
    report.remainingGovernance = runtime.getCurrentScript().getRemainingUsage();

    const folderId = report.folderId.ok ? report.folderId.value : null;
    log.audit({ title: 'ns_csv verify', details: JSON.stringify(report).slice(0, 3500) });
    if (folderId !== null) {
      file.create({ name: 'report.json', fileType: file.Type.JSON, contents: JSON.stringify(report, null, 2), folder: folderId }).save();
    }
  }

  return { execute: execute };
});
