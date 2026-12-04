const fs = require('fs');
const path = require('path');

test('ns_csv.js contains no project-specific identifiers', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'ns_csv.js'), 'utf8');
  expect(source).not.toMatch(/sw_|cm_if_cmn|\/IF\/|jkc/i);
});
