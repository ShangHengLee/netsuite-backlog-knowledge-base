const { loadModule } = require('./helpers/loadModule');

test('module loads and exposes its version', () => {
  expect(loadModule().VERSION).toBe('0.1.1');
});
