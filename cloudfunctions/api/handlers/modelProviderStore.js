const http = require('http');
const https = require('https');
const crypto = require('crypto');
const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

const MODEL_PROVIDERS_COLLECTION = 'modelProviders';
const ADMIN_AUDIT_LOGS_COLLECTION = 'adminAuditLogs';
const DEFAULT_TIMEOUT = 30000;
const FALLBACK_IMAGE_MODELS = [
  'cx/gpt-5.5-image',
  'cx/gpt-5.4-image',
  'cx/gpt-5.3-image',
  'cx/gpt-5.2-image',
];
const FALLBACK_ANALYSIS_MODEL = 'cx/gpt-5.5';

function errorMessage(err) {
  return err && err.message ? err.message : String(err || 'unknown error');
}

function messageIncludes(err, parts) {
  const message = errorMessage(err).toLowerCase();
  return parts.some((part) => message.includes(part));
}

function isMissingCollectionError(err) {
  return messageIncludes(err, [
    'database collection not exists',
    'collection not exists',
    'collection not exist',
    'collection does not exist',
  ]);
}

function stringValue(value, max = 500) {
  return String(value || '').trim().slice(0, max);
}

function numberValue(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function boolValue(value, fallback = false) {
  if (value === true || value === false) return value;
  return fallback;
}

function normalizeProviderId(value) {
  return stringValue(value, 80)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeBaseUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  let parsed;
  try {
    parsed = new URL(raw);
  } catch (_) {
    return '';
  }
  if (parsed.username || parsed.password || parsed.hash) return '';
  const allowInsecure = process.env.SNAPDOODLE_ALLOW_INSECURE_MODEL_UPSTREAM === 'true'
    || process.env.ALLOW_INSECURE_MODEL_UPSTREAM === 'true';
  if (parsed.protocol !== 'https:' && !(allowInsecure && parsed.protocol === 'http:')) return '';
  const stripped = parsed.toString().replace(/\/+$/, '');
  const base = stripped.replace(/\/+v1$/, '');
  return `${base}/v1`;
}

function normalizeModelId(modelId, fallback = '') {
  const raw = String(modelId || '').trim();
  if (!raw) return fallback;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,95}$/.test(raw)) return fallback;
  return raw;
}

function lineArray(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || '').trim()).filter(Boolean);
  }
  return String(value || '')
    .split(/[\n,，、]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function uniqueModels(value) {
  return Array.from(new Set(lineArray(value).map((item) => normalizeModelId(item, '')).filter(Boolean))).slice(0, 80);
}

function chooseAnalysisModel(models = [], fallback = FALLBACK_ANALYSIS_MODEL) {
  return normalizeModelId(
    models.find((model) => !/-image$/i.test(String(model || '')))
      || models[0]
      || fallback,
    fallback
  );
}

function maskSecret(value) {
  const text = String(value || '');
  if (!text) return '';
  if (text.length <= 8) return '********';
  return `${text.slice(0, 4)}...${text.slice(-4)}`;
}

function secretKey() {
  const material = process.env.MODEL_PROVIDER_SECRET
    || process.env.SNAPDOODLE_ADMIN_TOKEN
    || process.env.CODEX_IMAGE_API_KEY
    || process.env.OPENAI_API_KEY
    || 'snapdoodle-model-provider-secret';
  return crypto.createHash('sha256').update(String(material)).digest();
}

function encryptSecret(value) {
  const text = String(value || '');
  if (!text) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', secretKey(), iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    'v1',
    iv.toString('base64'),
    tag.toString('base64'),
    encrypted.toString('base64'),
  ].join(':');
}

function decryptSecret(value) {
  const text = String(value || '');
  if (!text) return '';
  if (!text.startsWith('v1:')) return text;
  const parts = text.split(':');
  if (parts.length !== 4) return '';
  try {
    const iv = Buffer.from(parts[1], 'base64');
    const tag = Buffer.from(parts[2], 'base64');
    const encrypted = Buffer.from(parts[3], 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', secretKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch (err) {
    console.warn('[modelProvider] api key decrypt failed:', errorMessage(err));
    return '';
  }
}

function hydrateProvider(provider = {}) {
  return {
    ...provider,
    apiKey: decryptSecret(provider.apiKeyCipher || provider.apiKey || ''),
  };
}

function providerInsertData(provider = {}) {
  const { apiKey, _id, ...rest } = provider;
  return {
    ...rest,
    apiKeyCipher: encryptSecret(apiKey),
  };
}

function providerUpdateData(provider = {}) {
  return {
    ...providerInsertData(provider),
    apiKey: _.remove(),
  };
}

function sanitizeProviderError(err, apiKey) {
  const key = String(apiKey || '');
  let message = errorMessage(err);
  if (key) {
    message = message.split(key).join('[api-key]');
  }
  return message;
}

function envProvider() {
  const apiKey = process.env.CODEX_IMAGE_API_KEY || process.env.OPENAI_API_KEY || '';
  const baseUrl = normalizeBaseUrl(
    process.env.CODEX_IMAGE_BASE_URL
      || process.env.OPENAI_GENERATION_BASE_URL
      || process.env.OPENAI_BASE_URL
      || ''
  );
  const defaultImageModel = normalizeModelId(
    process.env.CODEX_IMAGE_MODEL
      || process.env.OPENAI_GENERATION_IMAGE_MODEL
      || process.env.OPENAI_IMAGE_MODEL,
    'cx/gpt-5.5-image'
  );
  return {
    providerId: 'current-env',
    name: '当前环境变量',
    baseUrl,
    apiKey,
    defaultImageModel,
    analysisModel: normalizeModelId(process.env.SNAPDOODLE_STYLE_DRAFT_MODEL || process.env.OPENAI_TEXT_MODEL, FALLBACK_ANALYSIS_MODEL),
    models: FALLBACK_IMAGE_MODELS,
    allModels: [],
    status: 'active',
    isActive: true,
    sortOrder: 0,
    notes: '由云函数环境变量自动导入，可在后台另建 Provider 后切换。',
    source: 'env',
  };
}

function publicProvider(provider = {}) {
  return {
    providerId: provider.providerId || '',
    name: provider.name || provider.providerId || '',
    baseUrl: provider.baseUrl || '',
    defaultImageModel: provider.defaultImageModel || '',
    analysisModel: provider.analysisModel || '',
    models: Array.isArray(provider.models) ? provider.models : [],
    allModels: Array.isArray(provider.allModels) ? provider.allModels : [],
    status: provider.status || 'active',
    isActive: !!provider.isActive,
    sortOrder: Number(provider.sortOrder || 0),
    notes: provider.notes || '',
    source: provider.source || 'admin',
    hasApiKey: !!provider.apiKey,
    apiKeyMasked: maskSecret(provider.apiKey),
    apiKeyLast4: provider.apiKey ? String(provider.apiKey).slice(-4) : '',
    createdAt: provider.createdAt || '',
    updatedAt: provider.updatedAt || '',
  };
}

async function safeListProviders() {
  try {
    const res = await db.collection(MODEL_PROVIDERS_COLLECTION)
      .orderBy('sortOrder', 'asc')
      .limit(100)
      .get();
    return res && res.data ? res.data.map(hydrateProvider) : [];
  } catch (err) {
    if (isMissingCollectionError(err)) return [];
    throw err;
  }
}

async function getProviderById(providerId) {
  const id = normalizeProviderId(providerId);
  if (!id) return null;
  try {
    const res = await db.collection(MODEL_PROVIDERS_COLLECTION).where({ providerId: id }).limit(1).get();
    return res && res.data && res.data[0] ? hydrateProvider(res.data[0]) : null;
  } catch (err) {
    if (isMissingCollectionError(err)) return null;
    throw err;
  }
}

async function createAuditLog(action, target, detail = {}) {
  try {
    await db.collection(ADMIN_AUDIT_LOGS_COLLECTION).add({
      data: {
        action,
        target: target || '',
        detail,
        createdAt: db.serverDate(),
      },
    });
  } catch (err) {
    if (!isMissingCollectionError(err)) console.warn('[modelProviderAudit] write failed:', errorMessage(err));
  }
}

async function migrateLegacyProviderKeys(rows) {
  for (const row of rows) {
    if (row && row._id && row.apiKey && !row.apiKeyCipher) {
      try {
        await db.collection(MODEL_PROVIDERS_COLLECTION).doc(row._id).update({
          data: {
            apiKeyCipher: encryptSecret(row.apiKey),
            apiKey: _.remove(),
            updatedAt: db.serverDate(),
          },
        });
      } catch (err) {
        console.warn('[modelProvider] legacy key migration failed:', errorMessage(err));
      }
    }
  }
}

async function ensureDefaultProvider() {
  const rows = (await safeListProviders()).filter((item) => !item.isDeleted);
  if (rows.length) {
    await migrateLegacyProviderKeys(rows);
    return rows;
  }

  const fallback = envProvider();
  try {
    await db.collection(MODEL_PROVIDERS_COLLECTION).add({
      data: providerInsertData({
        ...fallback,
        createdAt: db.serverDate(),
        updatedAt: db.serverDate(),
      }),
    });
  } catch (err) {
    if (!isMissingCollectionError(err)) console.warn('[modelProvider] env seed failed:', errorMessage(err));
  }
  return [fallback];
}

async function listModelProviders() {
  const providers = await ensureDefaultProvider();
  const visible = providers
    .filter((item) => !item.isDeleted)
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
  const active = visible.find((item) => item.status !== 'archived' && item.isActive) || visible.find((item) => item.status !== 'archived') || null;
  return {
    providers: visible.map(publicProvider),
    activeProvider: active ? publicProvider(active) : null,
  };
}

function normalizeProviderInput(input = {}, existing = null) {
  const providerId = normalizeProviderId(input.providerId || (existing && existing.providerId) || input.name);
  if (!providerId) throw Object.assign(new Error('模型供应商 ID 必填'), { code: 1001 });

  const incomingKey = String(input.apiKey || '').trim();
  const preserveKey = !incomingKey || /\*{3,}/.test(incomingKey);
  const apiKey = preserveKey && existing ? existing.apiKey || '' : incomingKey;
  const models = uniqueModels(input.models);
  const allModels = uniqueModels(input.allModels || (existing && existing.allModels) || []);
  const defaultImageModel = normalizeModelId(input.defaultImageModel, models[0] || (existing && existing.defaultImageModel) || 'cx/gpt-5.5-image');
  const analysisModel = normalizeModelId(
    input.analysisModel || (existing && existing.analysisModel),
    chooseAnalysisModel(allModels, FALLBACK_ANALYSIS_MODEL)
  );
  const finalModels = models.length
    ? (models.includes(defaultImageModel) ? models : [defaultImageModel, ...models])
    : uniqueModels((existing && existing.models) || [defaultImageModel]);

  return {
    providerId,
    name: stringValue(input.name || (existing && existing.name) || providerId, 120),
    baseUrl: normalizeBaseUrl(input.baseUrl || (existing && existing.baseUrl) || ''),
    apiKey,
    defaultImageModel,
    analysisModel,
    models: finalModels,
    allModels,
    status: input.status === 'archived' ? 'archived' : 'active',
    isActive: boolValue(input.isActive, existing ? !!existing.isActive : false),
    sortOrder: Math.floor(numberValue(input.sortOrder, existing ? existing.sortOrder || 100 : 100)),
    notes: stringValue(input.notes, 1000),
    source: 'admin',
    createdAt: existing && existing.createdAt ? existing.createdAt : db.serverDate(),
    updatedAt: db.serverDate(),
  };
}

async function saveModelProvider(params = {}) {
  const input = params.provider || params;
  const providerId = normalizeProviderId(input.providerId || input.name);
  const existing = providerId ? await getProviderById(providerId) : null;
  const provider = normalizeProviderInput(input, existing);

  if (existing && existing._id) {
    await db.collection(MODEL_PROVIDERS_COLLECTION).doc(existing._id).update({ data: providerUpdateData(provider) });
  } else {
    await db.collection(MODEL_PROVIDERS_COLLECTION).add({ data: providerInsertData(provider) });
  }

  if (input.isActive === true) {
    await activateModelProvider({ providerId: provider.providerId });
  } else {
    await createAuditLog('saveModelProvider', provider.providerId, {
      baseUrl: provider.baseUrl,
      defaultImageModel: provider.defaultImageModel,
      modelCount: provider.models.length,
      hasApiKey: !!provider.apiKey,
      status: provider.status,
    });
  }
  const saved = await getProviderById(provider.providerId);
  return publicProvider(saved || provider);
}

async function activateModelProvider(params = {}) {
  const providerId = normalizeProviderId(params.providerId);
  if (!providerId) throw Object.assign(new Error('providerId is required'), { code: 1001 });
  const provider = await getProviderById(providerId);
  if (!provider || provider.status === 'archived' || provider.isDeleted) {
    throw Object.assign(new Error('模型供应商不存在或已下架'), { code: 1004 });
  }
  if (!provider.baseUrl || !provider.apiKey || !provider.defaultImageModel) {
    throw Object.assign(new Error('启用前必须填写 Base URL、API Key 和默认图片模型'), { code: 1001 });
  }
  try {
    await db.collection(MODEL_PROVIDERS_COLLECTION).where({ isActive: true }).update({
      data: { isActive: false, updatedAt: db.serverDate() },
    });
  } catch (err) {
    if (!isMissingCollectionError(err)) throw err;
  }
  await db.collection(MODEL_PROVIDERS_COLLECTION).doc(provider._id).update({
    data: { isActive: true, status: 'active', updatedAt: db.serverDate() },
  });
  await createAuditLog('activateModelProvider', providerId, {
    baseUrl: provider.baseUrl,
    defaultImageModel: provider.defaultImageModel,
    modelCount: (provider.models || []).length,
  });
  return publicProvider({ ...provider, isActive: true, status: 'active' });
}

async function archiveModelProvider(params = {}) {
  const providerId = normalizeProviderId(params.providerId);
  if (!providerId) throw Object.assign(new Error('providerId is required'), { code: 1001 });
  const provider = await getProviderById(providerId);
  if (!provider || !provider._id) return { providerId, archived: false };
  await db.collection(MODEL_PROVIDERS_COLLECTION).doc(provider._id).update({
    data: { status: 'archived', isActive: false, updatedAt: db.serverDate() },
  });
  await createAuditLog('archiveModelProvider', providerId, {});
  return { providerId, archived: true };
}

function pickClient(url) {
  return String(url || '').startsWith('https:') ? https : http;
}

function sendRequest(url, options = null) {
  return new Promise((resolve, reject) => {
    const client = pickClient(url);
    const request = client.request(url, {
      method: 'GET',
      headers: options && options.headers ? options.headers : {},
      timeout: DEFAULT_TIMEOUT,
    }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      response.on('end', () => {
        resolve({
          statusCode: response.statusCode || 0,
          body: Buffer.concat(chunks),
        });
      });
    });
    request.on('timeout', () => {
      request.destroy(new Error(`Request timed out: ${url}`));
    });
    request.on('error', reject);
    request.end();
  });
}

function parseImageModels(payload) {
  const rawList = Array.isArray(payload)
    ? payload
    : Array.isArray(payload && payload.data)
      ? payload.data
      : Array.isArray(payload && payload.models)
        ? payload.models
        : [];
  return rawList
    .map((item) => {
      if (typeof item === 'string') return item;
      return item && (item.id || item.model || item.name);
    })
    .map((item) => normalizeModelId(item, ''))
    .filter(Boolean);
}

async function fetchModelEndpoint(baseUrl, apiKey, pathName) {
  const headers = {
    Authorization: `Bearer ${apiKey}`,
    Connection: 'close',
  };
  const endpoint = `${baseUrl}${pathName}`;
  const response = await sendRequest(endpoint, { headers });
  const text = response.body.toString('utf8');
  let payload = null;
  try { payload = text ? JSON.parse(text) : null; } catch (_) {}
  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw Object.assign(new Error(`${endpoint} HTTP ${response.statusCode}`), { code: 1005 });
  }
  return {
    endpoint,
    statusCode: response.statusCode,
    models: parseImageModels(payload),
  };
}

async function fetchModels(baseUrl, apiKey) {
  const endpoints = [`${baseUrl}/models/image`, `${baseUrl}/models`];
  const errors = [];
  for (const endpoint of endpoints) {
    try {
      const pathName = endpoint.endsWith('/models/image') ? '/models/image' : '/models';
      return await fetchModelEndpoint(baseUrl, apiKey, pathName);
    } catch (err) {
      errors.push(`${endpoint} ${sanitizeProviderError(err, apiKey)}`);
    }
  }
  throw Object.assign(new Error(errors.join('; ')), { code: 1005 });
}

async function discoverModelProviderModels(params = {}) {
  let provider = null;
  if (params.provider && (params.provider.baseUrl || params.provider.apiKey || params.provider.providerId)) {
    const existing = await getProviderById(params.provider.providerId);
    provider = normalizeProviderInput(params.provider, existing);
  } else {
    provider = await getProviderById(params.providerId);
  }
  if (!provider) throw Object.assign(new Error('模型供应商不存在'), { code: 1004 });
  if (!provider.baseUrl || !provider.apiKey) {
    throw Object.assign(new Error('请先填写 Base URL 和 API Key'), { code: 1001 });
  }

  const imageResult = await fetchModelEndpoint(provider.baseUrl, provider.apiKey, '/models/image')
    .catch((err) => ({ error: sanitizeProviderError(err, provider.apiKey), models: [] }));
  const allResult = await fetchModelEndpoint(provider.baseUrl, provider.apiKey, '/models')
    .catch((err) => ({ error: sanitizeProviderError(err, provider.apiKey), models: [] }));
  const allModels = uniqueModels(allResult.models || []);
  const imageModels = uniqueModels(imageResult.models && imageResult.models.length
    ? imageResult.models
    : allModels.filter((model) => /-image$/i.test(model)));

  if (!imageModels.length && !allModels.length) {
    throw Object.assign(new Error(`未能从 ${provider.baseUrl} 获取模型：${imageResult.error || ''} ${allResult.error || ''}`.trim()), { code: 1005 });
  }

  return {
    imageEndpoint: imageResult.endpoint || `${provider.baseUrl}/models/image`,
    allEndpoint: allResult.endpoint || `${provider.baseUrl}/models`,
    imageModels,
    allModels,
    defaultImageModel: imageModels.includes(provider.defaultImageModel)
      ? provider.defaultImageModel
      : (imageModels[0] || provider.defaultImageModel || ''),
    analysisModel: allModels.includes(provider.analysisModel)
      ? provider.analysisModel
      : chooseAnalysisModel(allModels, provider.analysisModel || FALLBACK_ANALYSIS_MODEL),
    imageError: imageResult.error || '',
    allError: allResult.error || '',
  };
}

async function testModelProvider(params = {}) {
  let provider = null;
  if (params.provider && (params.provider.baseUrl || params.provider.apiKey || params.provider.providerId)) {
    const existing = await getProviderById(params.provider.providerId);
    provider = normalizeProviderInput(params.provider, existing);
  } else {
    provider = await getProviderById(params.providerId);
  }
  if (!provider) throw Object.assign(new Error('模型供应商不存在'), { code: 1004 });
  if (!provider.baseUrl || !provider.apiKey) {
    throw Object.assign(new Error('请先填写 Base URL 和 API Key'), { code: 1001 });
  }
  try {
    const result = await fetchModels(provider.baseUrl, provider.apiKey);
    return {
      ok: true,
      endpoint: result.endpoint,
      statusCode: result.statusCode,
      modelCount: result.models.length,
      models: result.models.slice(0, 20),
      defaultImageModel: provider.defaultImageModel || result.models[0] || '',
      analysisModel: provider.analysisModel || '',
    };
  } catch (err) {
    throw Object.assign(new Error(`模型供应商测试失败：${sanitizeProviderError(err, provider.apiKey)}`), { code: 1005 });
  }
}

async function resolveActiveImageProvider() {
  const providers = await ensureDefaultProvider();
  const active = providers.find((item) => (
    !item.isDeleted
    && item.status !== 'archived'
    && item.isActive
    && item.baseUrl
    && item.apiKey
  ));
  return active || envProvider();
}

function runtimeProviderPublic(provider) {
  const current = provider || {};
  return {
    providerId: current.providerId || '',
    name: current.name || current.providerId || '',
    source: current.source || 'admin',
    defaultImageModel: current.defaultImageModel || '',
  };
}

function newRequestId() {
  return crypto.randomBytes(8).toString('hex');
}

module.exports = {
  MODEL_PROVIDERS_COLLECTION,
  archiveModelProvider,
  listModelProviders,
  resolveActiveImageProvider,
  runtimeProviderPublic,
  saveModelProvider,
  testModelProvider,
  activateModelProvider,
  fetchModels,
  newRequestId,
  discoverModelProviderModels,
  chooseAnalysisModel,
};
