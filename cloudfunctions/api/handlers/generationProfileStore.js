const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const GENERATION_PROFILES_COLLECTION = 'generationProfiles';

const DEFAULT_PROFILE = {
  profileId: 'openai-images-json',
  name: 'OpenAI / 9Router 图片接口',
  protocol: 'openai-images-json',
  endpointPath: '/images/generations',
  imageInputMode: 'dataUrlField',
  imageField: 'image',
  responseParser: 'autoImage',
  defaultParams: {
    size: 'auto',
    quality: 'auto',
    background: 'auto',
    imageDetail: 'high',
    outputFormat: 'png',
    responseFormat: 'b64_json',
  },
  supportedModes: {
    image: true,
    text: true,
  },
  status: 'active',
  isActive: true,
  sortOrder: 0,
  notes: '默认适配 /v1/images/generations 的 OpenAI 兼容图片接口。',
  source: 'fallback',
};

const PROTOCOL_CATALOG = {
  'openai-images-json': {
    protocol: 'openai-images-json',
    label: 'OpenAI / 9Router 图片 JSON',
    family: 'openai-compatible',
    adapterStatus: 'supported',
    defaultEndpointPath: '/images/generations',
    description: '适配 9Router、OpenAI 兼容中转和返回 data[0].b64_json / data[0].url 的图片接口。',
  },
  'dashscope-wanx-image': {
    protocol: 'dashscope-wanx-image',
    label: '通义万相图片接口',
    family: 'dashscope-wanx',
    adapterStatus: 'planned',
    defaultEndpointPath: '/api/v1/services/aigc/image-generation/generation',
    description: '保留给国内模型的独立请求模板，参数和轮询/结果解析不能复用 OpenAI Images JSON。',
  },
  'custom-http-json': {
    protocol: 'custom-http-json',
    label: '自定义 HTTP JSON 图片接口',
    family: 'custom-http',
    adapterStatus: 'planned',
    defaultEndpointPath: '/images/generations',
    description: '保留给非 OpenAI 兼容供应商；接入时需要单独定义请求体映射和响应解析。',
  },
};

const ALLOWED_PROTOCOLS = Object.keys(PROTOCOL_CATALOG);
const ALLOWED_IMAGE_INPUT_MODES = ['dataUrlField', 'none', 'unsupported'];
const ALLOWED_RESPONSE_PARSERS = ['autoImage', 'dataB64Json', 'dataUrl', 'responsesImageCall'];
const ALLOWED_STATUS = ['active', 'archived'];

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

function slugValue(value, fallback = '') {
  const raw = stringValue(value || fallback, 80).toLowerCase();
  return raw
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function numberValue(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function boolValue(value, fallback = false) {
  if (value === true || value === false) return value;
  return fallback;
}

function pick(value, allowed, fallback) {
  const raw = stringValue(value, 80);
  return allowed.includes(raw) ? raw : fallback;
}

function protocolMeta(protocol) {
  return PROTOCOL_CATALOG[protocol] || PROTOCOL_CATALOG[DEFAULT_PROFILE.protocol];
}

function isRunnableProtocol(protocol) {
  return protocolMeta(protocol).adapterStatus === 'supported';
}

function normalizeEndpointPath(value) {
  const raw = stringValue(value || DEFAULT_PROFILE.endpointPath, 160).replace(/^\/+/, '');
  return `/${raw || 'images/generations'}`.replace(/\/+/g, '/');
}

function normalizeFieldName(value, fallback) {
  const raw = stringValue(value || fallback, 80);
  if (!/^[a-zA-Z][a-zA-Z0-9_]{0,79}$/.test(raw)) return fallback;
  return raw;
}

function normalizeDefaultParams(value = {}) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    size: stringValue(source.size || DEFAULT_PROFILE.defaultParams.size, 40),
    quality: stringValue(source.quality || DEFAULT_PROFILE.defaultParams.quality, 40),
    background: stringValue(source.background || DEFAULT_PROFILE.defaultParams.background, 40),
    imageDetail: stringValue(source.imageDetail || DEFAULT_PROFILE.defaultParams.imageDetail, 40),
    outputFormat: stringValue(source.outputFormat || DEFAULT_PROFILE.defaultParams.outputFormat, 40),
    responseFormat: stringValue(source.responseFormat || DEFAULT_PROFILE.defaultParams.responseFormat, 40),
  };
}

function normalizeSupportedModes(value = {}) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const modes = {
    image: boolValue(source.image, DEFAULT_PROFILE.supportedModes.image),
    text: boolValue(source.text, DEFAULT_PROFILE.supportedModes.text),
  };
  if (!modes.image && !modes.text) return { image: true, text: true };
  return modes;
}

function defaultGenerationProfile() {
  return {
    ...DEFAULT_PROFILE,
    defaultParams: { ...DEFAULT_PROFILE.defaultParams },
    supportedModes: { ...DEFAULT_PROFILE.supportedModes },
  };
}

function normalizeGenerationProfileInput(input = {}, existing = null) {
  const base = existing || defaultGenerationProfile();
  const profileId = slugValue(input.profileId || (existing && existing.profileId) || input.name);
  if (!profileId) {
    throw Object.assign(new Error('generation profile id is required'), { code: 1001 });
  }
  const protocol = pick(input.protocol || base.protocol, ALLOWED_PROTOCOLS, DEFAULT_PROFILE.protocol);
  const imageInputMode = pick(input.imageInputMode || base.imageInputMode, ALLOWED_IMAGE_INPUT_MODES, DEFAULT_PROFILE.imageInputMode);
  const endpointFallback = protocolMeta(protocol).defaultEndpointPath || DEFAULT_PROFILE.endpointPath;
  const endpointPath = input.endpointPath
    || (input.protocol && input.protocol !== base.protocol ? endpointFallback : base.endpointPath)
    || endpointFallback;
  return {
    profileId,
    name: stringValue(input.name || base.name || profileId, 120),
    protocol,
    endpointPath: normalizeEndpointPath(endpointPath),
    imageInputMode,
    imageField: normalizeFieldName(input.imageField || base.imageField, DEFAULT_PROFILE.imageField),
    responseParser: pick(input.responseParser || base.responseParser, ALLOWED_RESPONSE_PARSERS, DEFAULT_PROFILE.responseParser),
    defaultParams: normalizeDefaultParams(input.defaultParams || base.defaultParams),
    supportedModes: normalizeSupportedModes(input.supportedModes || base.supportedModes),
    status: pick(input.status || base.status, ALLOWED_STATUS, 'active'),
    isActive: boolValue(input.isActive, existing ? !!existing.isActive : false),
    sortOrder: Math.floor(numberValue(input.sortOrder, existing ? existing.sortOrder || 100 : 100)),
    notes: stringValue(input.notes, 1000),
    source: 'admin',
    createdAt: existing && existing.createdAt ? existing.createdAt : db.serverDate(),
    updatedAt: db.serverDate(),
  };
}

function publicGenerationProfile(profile = {}) {
  const normalized = normalizeGenerationProfileInput(profile, defaultGenerationProfile());
  const meta = protocolMeta(normalized.protocol);
  return {
    profileId: normalized.profileId,
    name: normalized.name,
    protocol: normalized.protocol,
    protocolLabel: meta.label,
    protocolFamily: meta.family,
    adapterStatus: meta.adapterStatus,
    protocolDescription: meta.description,
    endpointPath: normalized.endpointPath,
    imageInputMode: normalized.imageInputMode,
    imageField: normalized.imageField,
    responseParser: normalized.responseParser,
    defaultParams: normalized.defaultParams,
    supportedModes: normalized.supportedModes,
    status: normalized.status,
    isActive: !!normalized.isActive,
    sortOrder: Number(normalized.sortOrder || 0),
    notes: normalized.notes || '',
    source: profile.source || normalized.source || 'admin',
    createdAt: profile.createdAt || '',
    updatedAt: profile.updatedAt || '',
  };
}

function runtimeGenerationProfilePublic(profile = {}) {
  const normalized = publicGenerationProfile(profile);
  return {
    profileId: normalized.profileId,
    name: normalized.name,
    protocol: normalized.protocol,
    protocolLabel: normalized.protocolLabel,
    adapterStatus: normalized.adapterStatus,
    endpointPath: normalized.endpointPath,
    imageInputMode: normalized.imageInputMode,
    responseParser: normalized.responseParser,
    source: normalized.source,
  };
}

async function safeListProfiles() {
  try {
    const res = await db.collection(GENERATION_PROFILES_COLLECTION)
      .orderBy('sortOrder', 'asc')
      .limit(100)
      .get();
    return res && res.data ? res.data : [];
  } catch (err) {
    if (isMissingCollectionError(err)) return [];
    throw err;
  }
}

async function getProfileById(profileId) {
  const id = slugValue(profileId);
  if (!id) return null;
  try {
    const res = await db.collection(GENERATION_PROFILES_COLLECTION).where({ profileId: id }).limit(1).get();
    return res && res.data && res.data[0] ? res.data[0] : null;
  } catch (err) {
    if (isMissingCollectionError(err)) return null;
    throw err;
  }
}

async function createDefaultProfileRecord() {
  const profile = {
    ...normalizeGenerationProfileInput(defaultGenerationProfile(), null),
    source: 'system',
  };
  await db.collection(GENERATION_PROFILES_COLLECTION).add({ data: profile });
  return getProfileById(profile.profileId) || profile;
}

async function listGenerationProfiles() {
  const rows = (await safeListProfiles()).filter((item) => !item.isDeleted);
  const visible = rows.length ? rows : [defaultGenerationProfile()];
  const active = visible.find((item) => item.status !== 'archived' && item.isActive)
    || visible.find((item) => item.status !== 'archived')
    || defaultGenerationProfile();
  return {
    profiles: visible.map(publicGenerationProfile),
    activeProfile: publicGenerationProfile(active),
  };
}

async function saveGenerationProfile(params = {}) {
  const input = params.profile || params;
  const profileId = slugValue(input.profileId || input.name);
  const existing = profileId ? await getProfileById(profileId) : null;
  const profile = normalizeGenerationProfileInput(input, existing);

  if (existing && existing._id) {
    await db.collection(GENERATION_PROFILES_COLLECTION).doc(existing._id).update({ data: profile });
  } else {
    await db.collection(GENERATION_PROFILES_COLLECTION).add({ data: profile });
  }

  if (input.isActive === true) {
    return activateGenerationProfile({ profileId: profile.profileId });
  }
  const saved = await getProfileById(profile.profileId);
  return publicGenerationProfile(saved || profile);
}

async function activateGenerationProfile(params = {}) {
  const profileId = slugValue(params.profileId);
  if (!profileId) throw Object.assign(new Error('profileId is required'), { code: 1001 });
  let profile = await getProfileById(profileId);
  if (!profile && profileId === DEFAULT_PROFILE.profileId) {
    profile = await createDefaultProfileRecord();
  }
  if (!profile || profile.status === 'archived' || profile.isDeleted) {
    throw Object.assign(new Error('generation profile not found or archived'), { code: 1004 });
  }
  if (!isRunnableProtocol(profile.protocol)) {
    throw Object.assign(new Error(`接口模板「${profile.name || profile.profileId}」尚未接入云函数运行适配器，不能设为当前。`), { code: 1005 });
  }
  try {
    await db.collection(GENERATION_PROFILES_COLLECTION).where({ isActive: true }).update({
      data: { isActive: false, updatedAt: db.serverDate() },
    });
  } catch (err) {
    if (!isMissingCollectionError(err)) throw err;
  }
  await db.collection(GENERATION_PROFILES_COLLECTION).doc(profile._id).update({
    data: { isActive: true, status: 'active', updatedAt: db.serverDate() },
  });
  return publicGenerationProfile({ ...profile, isActive: true, status: 'active' });
}

async function archiveGenerationProfile(params = {}) {
  const profileId = slugValue(params.profileId);
  if (!profileId) throw Object.assign(new Error('profileId is required'), { code: 1001 });
  const profile = await getProfileById(profileId);
  if (!profile || !profile._id) return { profileId, archived: false };
  await db.collection(GENERATION_PROFILES_COLLECTION).doc(profile._id).update({
    data: { status: 'archived', isActive: false, updatedAt: db.serverDate() },
  });
  return { profileId, archived: true };
}

async function resolveActiveGenerationProfile() {
  const rows = (await safeListProfiles()).filter((item) => !item.isDeleted);
  const active = rows.find((item) => item.status !== 'archived' && item.isActive)
    || rows.find((item) => item.status !== 'archived');
  return active ? normalizeGenerationProfileInput(active, defaultGenerationProfile()) : defaultGenerationProfile();
}

module.exports = {
  GENERATION_PROFILES_COLLECTION,
  PROTOCOL_CATALOG,
  archiveGenerationProfile,
  activateGenerationProfile,
  defaultGenerationProfile,
  listGenerationProfiles,
  normalizeGenerationProfileInput,
  publicGenerationProfile,
  resolveActiveGenerationProfile,
  runtimeGenerationProfilePublic,
  saveGenerationProfile,
};
