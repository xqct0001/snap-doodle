const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const appSource = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');

function extractFunction(name, nextName) {
  let start = appSource.indexOf(`function ${name}`);
  const asyncStart = appSource.indexOf(`async function ${name}`);
  if (asyncStart >= 0 && (start < 0 || asyncStart < start)) start = asyncStart;
  const end = appSource.indexOf(nextName, start);
  if (start < 0 || end < 0) throw new Error(`Unable to extract ${name}`);
  return appSource.slice(start, end);
}

function createButton(disabled = false) {
  return { disabled, dataset: {} };
}

function testBusyDoesNotDisableEveryButton() {
  const buttons = [createButton(false), createButton(true), createButton(false)];
  const context = {
    document: {
      body: {
        classList: {
          busy: false,
          toggle(name, value) {
            if (name === 'busy') this.busy = !!value;
          },
        },
      },
      querySelectorAll(selector) {
        return selector === 'button' ? buttons : [];
      },
    },
    Array,
  };
  context.$$ = (selector) => Array.from(context.document.querySelectorAll(selector));

  vm.runInNewContext(`${extractFunction('setBusy', 'async function handle')}; setBusy(true);`, context);

  assert.strictEqual(context.document.body.classList.busy, true);
  assert.deepStrictEqual(buttons.map((button) => button.disabled), [false, true, false]);
}

function testConnectionPanelControlsAreWired() {
  assert.match(appSource, /byId\('saveSettingsBtn'\)\.addEventListener\('click'/);
  for (const id of ['envIdInput', 'tokenInput', 'functionInput']) {
    assert.ok(appSource.includes(`'${id}'`), `${id} should be read or written by app.js`);
  }
}

async function testCallAdminTimesOutStalledRequest() {
  const callAdminSource = extractFunction('callAdmin', 'function setView');
  const context = {
    state: { token: 'token', apiUrl: 'https://example.invalid/admin' },
    MAX_ADMIN_JSON_BODY_BYTES: 96 * 1024,
    ADMIN_REQUEST_TIMEOUT_MS: 20,
    TextEncoder,
    AbortController,
    clearTimeout,
    setTimeout,
    JSON,
    Error,
    String,
    fetch(_url, options = {}) {
      return new Promise((_resolve, reject) => {
        if (options.signal) {
          options.signal.addEventListener('abort', () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }
      });
    },
  };
  vm.runInNewContext(`${callAdminSource}; globalThis.run = callAdmin;`, context);

  const start = Date.now();
  await assert.rejects(
    () => context.run('getOverview'),
    /超时|timeout|timed out/i,
  );
  assert.ok(Date.now() - start < 1000, 'stalled request should fail quickly in tests');
}

function testAdminTokenUsesSessionStorageOnly() {
  let localPayload = null;
  let sessionPayload = null;
  const context = {
    state: { envId: '', apiUrl: '', token: '' },
    DEFAULT_ENV_ID: 'default-env',
    SETTINGS_KEY: 'settings',
    LEGACY_SETTINGS_KEY: 'legacy-settings',
    TOKEN_SESSION_KEY: 'admin-token',
    normalizeApiUrl: (value) => value || 'default-api',
    inputValue(id) {
      return {
        loginEnvIdInput: 'env-1',
        envIdInput: '',
        loginApiInput: 'https://api.example',
        functionInput: '',
        loginTokenInput: 'secret-token',
        tokenInput: '',
      }[id] || '';
    },
    syncSettingsInputs() {},
    showToast() {},
    localStorage: {
      setItem(_key, value) {
        localPayload = JSON.parse(value);
      },
    },
    sessionStorage: {
      setItem(_key, value) {
        sessionPayload = value;
      },
    },
    JSON,
  };
  vm.runInNewContext(`${extractFunction('saveSettings', 'function showLogin')}; saveSettings();`, context);

  assert.deepStrictEqual(localPayload, {
    envId: 'env-1',
    apiUrl: 'https://api.example',
  });
  assert.strictEqual(sessionPayload, 'secret-token');
}

function testLegacyLocalStorageTokenIsNotRestored() {
  const context = {
    state: { envId: '', apiUrl: '', token: '' },
    DEFAULT_ENV_ID: 'default-env',
    DEFAULT_API_URL: 'default-api',
    SETTINGS_KEY: 'settings',
    LEGACY_SETTINGS_KEY: 'legacy-settings',
    TOKEN_SESSION_KEY: 'admin-token',
    normalizeApiUrl: (value) => value || 'default-api',
    syncSettingsInputs() {},
    localStorage: {
      getItem(key) {
        if (key === 'settings') {
          return JSON.stringify({
            envId: 'env-from-local',
            apiUrl: 'https://api.example',
            token: 'legacy-local-token',
          });
        }
        return '';
      },
    },
    sessionStorage: {
      getItem() {
        return 'session-token';
      },
    },
    JSON,
  };
  vm.runInNewContext(`${extractFunction('loadSettings', 'function saveSettings')}; loadSettings();`, context);

  assert.strictEqual(context.state.envId, 'env-from-local');
  assert.strictEqual(context.state.apiUrl, 'https://api.example');
  assert.strictEqual(context.state.token, 'session-token');
}

(async () => {
  testBusyDoesNotDisableEveryButton();
  testConnectionPanelControlsAreWired();
  testAdminTokenUsesSessionStorageOnly();
  testLegacyLocalStorageTokenIsNotRestored();
  await testCallAdminTimesOutStalledRequest();
  console.log('adminRuntime tests passed');
})();
