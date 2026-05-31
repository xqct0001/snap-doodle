const assert = require('assert');

async function loadApiWithOrigins(value) {
  const indexPath = require.resolve('../index');
  delete require.cache[indexPath];
  if (value === undefined) {
    delete process.env.SNAPDOODLE_ADMIN_ALLOWED_ORIGINS;
  } else {
    process.env.SNAPDOODLE_ADMIN_ALLOWED_ORIGINS = value;
  }
  return require('../index');
}

async function testUnknownOriginIsNotAllowed() {
  const api = await loadApiWithOrigins('https://admin.example');
  const res = await api.main({
    httpMethod: 'OPTIONS',
    headers: { origin: 'https://evil.example' },
  }, {});

  assert.strictEqual(res.statusCode, 204);
  assert.strictEqual(res.headers['access-control-allow-origin'], undefined);
  assert.strictEqual(res.headers.vary, 'Origin');
}

async function testConfiguredOriginIsAllowed() {
  const api = await loadApiWithOrigins('https://admin.example');
  const res = await api.main({
    httpMethod: 'OPTIONS',
    headers: { origin: 'https://admin.example' },
  }, {});

  assert.strictEqual(res.statusCode, 204);
  assert.strictEqual(res.headers['access-control-allow-origin'], 'https://admin.example');
  assert.strictEqual(res.headers.vary, 'Origin');
}

(async () => {
  await testUnknownOriginIsNotAllowed();
  await testConfiguredOriginIsAllowed();
  console.log('index CORS tests passed');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
