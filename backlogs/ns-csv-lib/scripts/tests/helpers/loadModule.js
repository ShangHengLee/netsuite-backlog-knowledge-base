const fs = require('fs');
const path = require('path');

const SOURCE = path.join(__dirname, '..', '..', 'src', 'ns_csv.js');

/**
 * Loads src/ns_csv.js with a fake AMD define(), injecting mocks for the
 * NetSuite modules it depends on. Returns the module's exports.
 * Unspecified modules default to {}; N/log defaults to jest.fn() stubs.
 */
function loadModule(mocks = {}) {
  const deps = {
    'N/file': {},
    'N/query': {},
    'N/log': { error: jest.fn(), debug: jest.fn(), audit: jest.fn() },
    ...mocks,
  };
  let exported;
  const define = (names, factory) => {
    exported = factory(...names.map((n) => deps[n]));
  };
  new Function('define', fs.readFileSync(SOURCE, 'utf8'))(define);
  return exported;
}

module.exports = { loadModule };
