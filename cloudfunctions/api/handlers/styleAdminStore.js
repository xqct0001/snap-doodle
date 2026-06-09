const cloud = require('wx-server-sdk');
const crypto = require('crypto');
const prompts = require('../prompts');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const STYLE_CATEGORIES_COLLECTION = 'styleCategories';
const STYLE_DRAFTS_COLLECTION = 'styleDrafts';
const STYLE_RELEASES_COLLECTION = 'styleReleases';
const CURRENT_RELEASE_ID = 'current';
const MAX_IMAGE_BYTES = 1024 * 1024;

function errorMessage(err) {
  return err && err.message ? err.message : String(err || 'unknown error');
}

function isMissingCollectionError(err) {
  return errorMessage(err).toLowerCase().includes('collection not exist')
    || errorMessage(err).toLowerCase().includes('collection does not exist');
}

function nowIso() {
  return new Date().toISOString();
}

function stringValue(value, max = 2000) {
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
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function boolValue(value, fallback = false) {
  if (value === true || value === false) return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

function normalizeStatus(value, fallback = 'active') {
  const status = stringValue(value, 20);
  if (status === 'draft' || status === 'archived' || status === 'active') return status;
  return fallback;
}

function arrayValue(value, maxItems = 20, itemMax = 120) {
  if (Array.isArray(value)) {
    return value.map((item) => stringValue(item, itemMax)).filter(Boolean).slice(0, maxItems);
  }
  return String(value || '')
    .split(/[\n,，]/)
    .map((item) => stringValue(item, itemMax))
    .filter(Boolean)
    .slice(0, maxItems);
}

function objectValue(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function normalizeName(value) {
  const source = objectValue(value);
  const zh = stringValue(source.zh || value, 80);
  const en = stringValue(source.en || '', 120);
  return { zh, en };
}

function normalizePromptTemplate(value) {
  const source = objectValue(value);
  return {
    system: stringValue(source.system, 4000),
    user: stringValue(source.user, 8000),
    negativeHints: arrayValue(source.negativeHints, 50),
  };
}

function normalizeParams(value) {
  const source = objectValue(value);
  const params = {};
  if (source.size) params.size = stringValue(source.size, 40);
  if (source.quality) params.quality = stringValue(source.quality, 40);
  return params;
}

function normalizePreviewTheme(value) {
  const source = objectValue(value);
  return {
    start: stringValue(source.start, 20),
    end: stringValue(source.end, 20),
    accent: stringValue(source.accent, 20),
    ink: stringValue(source.ink, 20),
  };
}

function displayName(name) {
  if (name && name.zh) return name.zh;
  if (name && name.en) return name.en;
  return '';
}

function styleDisplayName(style) {
  return displayName(style && style.name) || (style && style.styleId) || '';
}

function normalizeCategory(input = {}) {
  const categoryId = slugValue(input.categoryId || input.id || input.name);
  if (!categoryId) throw Object.assign(new Error('分类 ID 不能为空'), { code: 1001 });
  return {
    categoryId,
    name: normalizeName(input.name || categoryId),
    icon: stringValue(input.icon || categoryId.slice(0, 2).toUpperCase(), 8).toUpperCase(),
    sortOrder: numberValue(input.sortOrder, 100),
    status: normalizeStatus(input.status),
  };
}

function normalizeStyle(input = {}) {
  const styleId = slugValue(input.styleId || input.id || (input.name && input.name.en) || (input.name && input.name.zh));
  if (!styleId) throw Object.assign(new Error('灵感卡 ID 不能为空'), { code: 1001 });
  const categoryId = slugValue(input.categoryId);
  if (!categoryId) throw Object.assign(new Error('请选择分类'), { code: 1001 });
  const promptTemplate = normalizePromptTemplate(input.promptTemplate || input.prompt || {});
  if (!promptTemplate.user) {
    throw Object.assign(new Error('Prompt 内容不能为空'), { code: 1001 });
  }
  const name = normalizeName(input.name || styleId);
  return {
    styleId,
    name,
    categoryId,
    priority: numberValue(input.priority, 0),
    tags: arrayValue(input.tags, 30),
    suitableFor: arrayValue(input.suitableFor, 30),
    description: stringValue(input.description, 500),
    promptSummary: stringValue(input.promptSummary || input.description, 500),
    coverImage: stringValue(input.coverImage, 500),
    sampleImages: arrayValue(input.sampleImages, 12, 500),
    previewTheme: normalizePreviewTheme(input.previewTheme),
    allowText: boolValue(input.allowText, false),
    preserveIdentity: boolValue(input.preserveIdentity, true),
    modelPrefer: stringValue(input.modelPrefer || 'gpt-image-2', 100),
    params: normalizeParams(input.params),
    promptTemplate,
    version: stringValue(input.version || '1.0.0', 40),
    status: normalizeStatus(input.status),
  };
}

function normalizeFullStyle(style, categoryMeta = {}) {
  const promptTemplate = normalizePromptTemplate(style.promptTemplate || style.prompt || {});
  const status = normalizeStatus(style.status, style.isActive === false ? 'draft' : 'active');
  const runtime = style.runtime || {};
  const display = style.display || {};
  const name = normalizeName(style.name || display.name || style.styleId);
  const description = stringValue(style.description || display.description, 500);
  const promptSummary = stringValue(style.promptSummary || display.promptSummary || description, 500);
  return {
    ...style,
    styleId: stringValue(style.styleId, 80),
    name,
    categoryId: stringValue(style.categoryId || categoryMeta.categoryId, 80),
    priority: numberValue(style.priority, 0),
    tags: arrayValue(style.tags || display.tags, 30),
    suitableFor: arrayValue(style.suitableFor || display.suitableFor, 30),
    description,
    promptSummary,
    coverImage: stringValue(style.coverImage || display.coverImage, 500),
    sampleImages: arrayValue(style.sampleImages || display.sampleImages, 12, 500),
    previewTheme: normalizePreviewTheme(style.previewTheme || display.previewTheme),
    allowText: boolValue(style.allowText, boolValue(runtime.allowText, false)),
    preserveIdentity: boolValue(style.preserveIdentity, runtime.preserveIdentity !== false),
    modelPrefer: stringValue(style.modelPrefer || runtime.modelPrefer || 'gpt-image-2', 100),
    params: normalizeParams(style.params || runtime.params),
    promptTemplate,
    prompt: {
      ...promptTemplate,
      version: stringValue(style.version || (style.prompt && style.prompt.version) || '1.0.0', 40),
      summary: promptSummary,
    },
    runtime: {
      modelPrefer: stringValue(style.modelPrefer || runtime.modelPrefer || 'gpt-image-2', 100),
      params: normalizeParams(style.params || runtime.params),
      allowText: boolValue(style.allowText, boolValue(runtime.allowText, false)),
      preserveIdentity: boolValue(style.preserveIdentity, runtime.preserveIdentity !== false),
    },
    display: {
      name,
      description,
      tags: arrayValue(style.tags || display.tags, 30),
      suitableFor: arrayValue(style.suitableFor || display.suitableFor, 30),
      coverImage: stringValue(style.coverImage || display.coverImage, 500),
      sampleImages: arrayValue(style.sampleImages || display.sampleImages, 12, 500),
      promptSummary,
      previewTheme: normalizePreviewTheme(style.previewTheme || display.previewTheme),
    },
    lifecycle: {
      status,
      owner: stringValue(style.owner || (style.lifecycle && style.lifecycle.owner) || 'snapdoodle', 80),
      createdAt: stringValue(style.createdAt || (style.lifecycle && style.lifecycle.createdAt) || style.updatedAt, 80),
      updatedAt: stringValue(style.updatedAt || (style.lifecycle && style.lifecycle.updatedAt), 80),
      archivedAt: stringValue(style.archivedAt || (style.lifecycle && style.lifecycle.archivedAt), 80),
      archivedReason: stringValue(style.archivedReason || (style.lifecycle && style.lifecycle.archivedReason), 200),
      replacedBy: stringValue(style.replacedBy || (style.lifecycle && style.lifecycle.replacedBy), 80),
    },
    isActive: status === 'active',
    status,
    version: stringValue(style.version || (style.prompt && style.prompt.version) || '1.0.0', 40),
    updatedAt: stringValue(style.updatedAt || (style.lifecycle && style.lifecycle.updatedAt), 80),
  };
}

function toDisplayStyle(style) {
  const full = normalizeFullStyle(style);
  return {
    styleId: full.styleId,
    name: full.name,
    categoryId: full.categoryId,
    priority: full.priority || 0,
    tags: full.display.tags,
    suitableFor: full.display.suitableFor,
    description: full.display.description,
    promptSummary: full.display.promptSummary,
    coverImage: full.display.coverImage,
    sampleImages: full.display.sampleImages,
    previewTheme: full.display.previewTheme,
    allowText: full.runtime.allowText,
    preserveIdentity: full.runtime.preserveIdentity,
    version: full.version || '1.0.0',
    updatedAt: full.lifecycle.updatedAt,
    status: full.lifecycle.status,
  };
}

function sortCategories(categories) {
  return [...categories].sort((a, b) => {
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return String(a.categoryId || '').localeCompare(String(b.categoryId || ''));
  });
}

function sortStyles(styles) {
  return [...styles].sort((a, b) => {
    if ((b.priority || 0) !== (a.priority || 0)) return (b.priority || 0) - (a.priority || 0);
    return String(a.styleId || '').localeCompare(String(b.styleId || ''));
  });
}

function shapeCategory(category, styles, displayOnly) {
  return {
    categoryId: category.categoryId,
    name: category.name,
    icon: category.icon,
    sortOrder: category.sortOrder || 0,
    status: category.status || 'active',
    styles: sortStyles(styles).map((style) => displayOnly ? toDisplayStyle(style) : normalizeFullStyle(style, category)),
  };
}

function buildCatalog(categoryDocs, styleDocs, options = {}) {
  const includeArchived = options.includeArchived === true;
  const displayOnly = options.displayOnly === true;
  const categories = sortCategories((categoryDocs || []).map(normalizeCategory))
    .filter((category) => includeArchived || category.status === 'active');
  const categoryMap = categories.reduce((acc, category) => {
    acc[category.categoryId] = category;
    return acc;
  }, {});
  const styles = (styleDocs || [])
    .map((style) => normalizeFullStyle(style, categoryMap[style.categoryId] || {}))
    .filter((style) => includeArchived || style.status === 'active')
    .filter((style) => categoryMap[style.categoryId]);

  return {
    categories: categories
      .map((category) => shapeCategory(
        category,
        styles.filter((style) => style.categoryId === category.categoryId),
        displayOnly
      ))
      .filter((category) => includeArchived || category.styles.length > 0),
  };
}

function isCloudFileId(value) {
  return String(value || '').startsWith('cloud://');
}

function collectCatalogFileIds(catalog) {
  const fileIds = new Set();
  ((catalog && catalog.categories) || []).forEach((category) => {
    (category.styles || []).forEach((style) => {
      if (isCloudFileId(style.coverImage)) fileIds.add(style.coverImage);
      (style.sampleImages || []).forEach((fileId) => {
        if (isCloudFileId(fileId)) fileIds.add(fileId);
      });
    });
  });
  return Array.from(fileIds);
}

async function getTempUrlMap(fileIds) {
  if (!fileIds.length || typeof cloud.getTempFileURL !== 'function') return {};
  try {
    const res = await cloud.getTempFileURL({ fileList: fileIds });
    return ((res && res.fileList) || []).reduce((acc, item) => {
      if (item && item.fileID && item.tempFileURL) acc[item.fileID] = item.tempFileURL;
      return acc;
    }, {});
  } catch (err) {
    console.warn('[styleAdminStore] get temp file urls failed:', errorMessage(err));
    return {};
  }
}

function attachCatalogPreviewUrls(catalog, urlMap) {
  if (!catalog || !Array.isArray(catalog.categories)) return catalog;
  return {
    ...catalog,
    categories: catalog.categories.map((category) => ({
      ...category,
      styles: (category.styles || []).map((style) => {
        const sampleImageUrls = (style.sampleImages || []).map((fileId) => urlMap[fileId] || '').filter(Boolean);
        const coverImageUrl = urlMap[style.coverImage] || (!isCloudFileId(style.coverImage) ? style.coverImage : '') || sampleImageUrls[0] || '';
        return {
          ...style,
          coverImageUrl,
          sampleImageUrls,
        };
      }),
    })),
  };
}

async function withAdminPreviewUrls(catalog) {
  const urlMap = await getTempUrlMap(collectCatalogFileIds(catalog));
  return attachCatalogPreviewUrls(catalog, urlMap);
}

function codeFullCatalog(options = {}) {
  return prompts.getAllStyles({ includeArchived: options.includeArchived === true });
}

function codeDisplayCatalog(options = {}) {
  return prompts.getDisplayCatalog({ includeArchived: options.includeArchived === true });
}

async function getCollection(collectionName) {
  try {
    const res = await db.collection(collectionName).limit(1000).get();
    return res.data || [];
  } catch (err) {
    if (isMissingCollectionError(err)) return [];
    throw err;
  }
}

async function getDoc(collectionName, id) {
  try {
    const res = await db.collection(collectionName).doc(id).get();
    return res && res.data ? res.data : null;
  } catch (err) {
    if (isMissingCollectionError(err)) return null;
    return null;
  }
}

async function setDoc(collectionName, id, data) {
  await db.collection(collectionName).doc(id).set({
    data: {
      ...data,
      updatedAt: db.serverDate(),
    },
  });
}

async function updateDoc(collectionName, id, data) {
  await db.collection(collectionName).doc(id).update({
    data: {
      ...data,
      updatedAt: db.serverDate(),
    },
  });
}

async function deleteDoc(collectionName, id) {
  try {
    await db.collection(collectionName).doc(id).remove();
  } catch (err) {
    if (!isMissingCollectionError(err)) throw err;
  }
}

async function getDraftCatalog(options = {}) {
  const categories = await getCollection(STYLE_CATEGORIES_COLLECTION);
  const styles = await getCollection(STYLE_DRAFTS_COLLECTION);
  if (!categories.length && !styles.length) {
    return {
      seeded: false,
      catalog: options.displayOnly ? codeDisplayCatalog(options) : codeFullCatalog(options),
    };
  }
  return {
    seeded: true,
    catalog: buildCatalog(categories, styles, options),
  };
}

async function getPublishedRelease() {
  return getDoc(STYLE_RELEASES_COLLECTION, CURRENT_RELEASE_ID);
}

async function getPublishedCatalog(options = {}) {
  const release = await getPublishedRelease();
  if (!release || !release.catalog || !Array.isArray(release.catalog.categories)) {
    return null;
  }
  if (!options.displayOnly) return release.catalog;
  return {
    categories: (release.catalog.categories || []).map((category) => ({
      ...category,
      styles: (category.styles || []).map(toDisplayStyle),
    })),
  };
}

async function getPublishedDisplayCatalog() {
  return getPublishedCatalog({ displayOnly: true });
}

async function getPublishedStyle(styleId) {
  const release = await getPublishedRelease();
  if (!release || !release.catalog) return null;
  const categories = release.catalog.categories || [];
  for (const category of categories) {
    const style = (category.styles || []).find((item) => item.styleId === styleId);
    if (style && style.status !== 'archived') return normalizeFullStyle(style, category);
  }
  return null;
}

async function seedFromCode(options = {}) {
  const overwrite = options.overwrite === true;
  const catalog = codeFullCatalog();
  const categories = prompts.getCategories();
  const existingCategories = overwrite ? [] : await getCollection(STYLE_CATEGORIES_COLLECTION);
  const existingStyles = overwrite ? [] : await getCollection(STYLE_DRAFTS_COLLECTION);
  const existingCategoryIds = new Set(existingCategories.map((item) => item.categoryId));
  const existingStyleIds = new Set(existingStyles.map((item) => item.styleId));
  let categoryCount = 0;
  let styleCount = 0;

  for (const category of categories) {
    if (!overwrite && existingCategoryIds.has(category.categoryId)) continue;
    await setDoc(STYLE_CATEGORIES_COLLECTION, category.categoryId, {
      ...normalizeCategory(category),
      createdAt: db.serverDate(),
    });
    categoryCount += 1;
  }

  for (const category of catalog.categories || []) {
    for (const style of category.styles || []) {
      if (!overwrite && existingStyleIds.has(style.styleId)) continue;
      const full = normalizeFullStyle(style, category);
      await setDoc(STYLE_DRAFTS_COLLECTION, full.styleId, {
        styleId: full.styleId,
        name: full.name,
        categoryId: full.categoryId,
        priority: full.priority,
        tags: full.display.tags,
        suitableFor: full.display.suitableFor,
        description: full.display.description,
        promptSummary: full.display.promptSummary,
        coverImage: full.display.coverImage,
        sampleImages: full.display.sampleImages,
        previewTheme: full.display.previewTheme,
        allowText: full.runtime.allowText,
        preserveIdentity: full.runtime.preserveIdentity,
        modelPrefer: full.runtime.modelPrefer,
        params: full.runtime.params,
        promptTemplate: full.promptTemplate,
        version: full.version,
        status: full.status,
        createdAt: db.serverDate(),
      });
      styleCount += 1;
    }
  }

  return { categoryCount, styleCount };
}

async function saveCategory(input) {
  const category = normalizeCategory(input);
  const existing = await getDoc(STYLE_CATEGORIES_COLLECTION, category.categoryId);
  await setDoc(STYLE_CATEGORIES_COLLECTION, category.categoryId, {
    ...category,
    createdAt: existing && existing.createdAt ? existing.createdAt : db.serverDate(),
  });
  return category;
}

async function archiveCategory(categoryId) {
  const id = slugValue(categoryId);
  if (!id) throw Object.assign(new Error('分类 ID 不能为空'), { code: 1001 });
  await updateDoc(STYLE_CATEGORIES_COLLECTION, id, { status: 'archived' });
  return { categoryId: id, status: 'archived' };
}

async function saveStyle(input) {
  const style = normalizeStyle(input);
  const existing = await getDoc(STYLE_DRAFTS_COLLECTION, style.styleId);
  await setDoc(STYLE_DRAFTS_COLLECTION, style.styleId, {
    ...style,
    createdAt: existing && existing.createdAt ? existing.createdAt : db.serverDate(),
  });
  return style;
}

async function archiveStyle(styleId) {
  const id = slugValue(styleId);
  if (!id) throw Object.assign(new Error('灵感卡 ID 不能为空'), { code: 1001 });
  await updateDoc(STYLE_DRAFTS_COLLECTION, id, {
    status: 'archived',
    archivedAt: db.serverDate(),
  });
  return { styleId: id, status: 'archived' };
}

async function deleteStyle(styleId) {
  const id = slugValue(styleId);
  if (!id) throw Object.assign(new Error('灵感卡 ID 不能为空'), { code: 1001 });
  await deleteDoc(STYLE_DRAFTS_COLLECTION, id);
  return { styleId: id, status: 'deleted' };
}

function findCatalogStyle(catalog, styleId) {
  const id = slugValue(styleId);
  for (const category of (catalog && catalog.categories) || []) {
    const style = (category.styles || []).find((item) => item.styleId === id);
    if (style) return { category, style: normalizeFullStyle(style, category) };
  }
  return null;
}

function mergePublishedStyle(catalog, sourceCategory, sourceStyle) {
  const targetCategoryId = sourceCategory.categoryId;
  const styleId = sourceStyle.styleId;
  const categories = ((catalog && catalog.categories) || []).map((category) => ({
    ...category,
    styles: (category.styles || []).filter((style) => style.styleId !== styleId),
  }));
  let target = categories.find((category) => category.categoryId === targetCategoryId);
  if (!target) {
    target = {
      categoryId: sourceCategory.categoryId,
      name: sourceCategory.name,
      icon: sourceCategory.icon,
      sortOrder: sourceCategory.sortOrder || 0,
      status: sourceCategory.status || 'active',
      styles: [],
    };
    categories.push(target);
  } else {
    target.name = sourceCategory.name;
    target.icon = sourceCategory.icon;
    target.sortOrder = sourceCategory.sortOrder || target.sortOrder || 0;
    target.status = sourceCategory.status || target.status || 'active';
  }
  target.styles = sortStyles([...(target.styles || []), sourceStyle]);
  return { categories: sortCategories(categories) };
}

async function publishStyle(styleId, adminId = '') {
  const id = slugValue(styleId);
  if (!id) throw Object.assign(new Error('灵感卡 ID 不能为空'), { code: 1001 });
  const draft = await getDraftCatalog({ includeArchived: false, displayOnly: false });
  const found = findCatalogStyle(draft.catalog, id);
  if (!found) throw Object.assign(new Error(`没有找到可更新的灵感卡：${id}`), { code: 1001 });
  if (found.style.status !== 'active') {
    throw Object.assign(new Error('只有已上架状态的灵感卡可以更新到小程序'), { code: 1001 });
  }

  const current = await getPublishedRelease();
  const currentCatalog = current && current.catalog ? current.catalog : { categories: [] };
  const catalog = mergePublishedStyle(currentCatalog, found.category, found.style);
  const styleCount = catalog.categories.reduce((sum, category) => sum + (category.styles || []).length, 0);
  const publishedAt = nowIso();
  const releaseId = crypto.createHash('sha1').update(`${id}:${Date.now()}:${Math.random()}`).digest('hex').slice(0, 16);
  const release = {
    ...(current || {}),
    releaseId,
    version: publishedAt.replace(/[-:.TZ]/g, '').slice(0, 14),
    source: 'admin-style',
    publishedAt,
    publishedBy: stringValue(adminId, 80),
    publishedStyleId: id,
    categoryCount: catalog.categories.length,
    styleCount,
    catalog,
  };
  await setDoc(STYLE_RELEASES_COLLECTION, CURRENT_RELEASE_ID, release);
  return {
    releaseId,
    version: release.version,
    publishedAt,
    categoryCount: release.categoryCount,
    styleCount,
    styleId: id,
  };
}

async function publishCatalog(adminId = '') {
  const draft = await getDraftCatalog({ includeArchived: false, displayOnly: false });
  const catalog = draft.catalog;
  if (!catalog.categories || !catalog.categories.length) {
    throw Object.assign(new Error('没有可发布的灵感卡'), { code: 1001 });
  }
  const styleCount = catalog.categories.reduce((sum, category) => sum + (category.styles || []).length, 0);
  if (!styleCount) throw Object.assign(new Error('没有可发布的灵感卡'), { code: 1001 });
  const releaseId = crypto.createHash('sha1').update(`${Date.now()}:${Math.random()}`).digest('hex').slice(0, 16);
  const publishedAt = nowIso();
  const release = {
    releaseId,
    version: publishedAt.replace(/[-:.TZ]/g, '').slice(0, 14),
    source: 'admin',
    publishedAt,
    publishedBy: stringValue(adminId, 80),
    categoryCount: catalog.categories.length,
    styleCount,
    catalog,
  };
  await setDoc(STYLE_RELEASES_COLLECTION, CURRENT_RELEASE_ID, release);
  return {
    releaseId,
    version: release.version,
    publishedAt,
    categoryCount: release.categoryCount,
    styleCount,
  };
}

function fileExtension(filename, mimeType) {
  const clean = String(filename || '').split('?')[0].toLowerCase();
  const match = clean.match(/\.([a-z0-9]+)$/);
  if (match && ['jpg', 'jpeg', 'png', 'webp'].includes(match[1])) return match[1] === 'jpeg' ? 'jpg' : match[1];
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

async function uploadAsset(input) {
  const mimeType = stringValue(input.mimeType || '', 80).toLowerCase();
  if (!mimeType.startsWith('image/')) {
    throw Object.assign(new Error('只支持图片文件'), { code: 1001 });
  }
  const rawBase64 = stringValue(input.base64, MAX_IMAGE_BYTES * 2);
  const base64 = rawBase64.includes(',') ? rawBase64.split(',').pop() : rawBase64;
  const buffer = Buffer.from(base64, 'base64');
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) {
    throw Object.assign(new Error('图片需小于 1MB'), { code: 1001 });
  }
  const styleId = slugValue(input.styleId || 'misc');
  const kind = ['cover', 'sample'].includes(input.kind) ? input.kind : 'cover';
  const ext = fileExtension(input.filename, mimeType);
  const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 10);
  const cloudPath = `style-assets-admin/${styleId}/${kind}/${Date.now()}_${hash}.${ext}`;
  const uploaded = await cloud.uploadFile({
    cloudPath,
    fileContent: buffer,
  });
  const fileId = uploaded && uploaded.fileID ? uploaded.fileID : '';
  const urlMap = await getTempUrlMap(fileId ? [fileId] : []);
  return {
    fileId,
    fileUrl: urlMap[fileId] || '',
    cloudPath,
    size: buffer.length,
    mimeType,
    kind,
  };
}

async function listAdminCatalog() {
  const draft = await getDraftCatalog({ includeArchived: true, displayOnly: false });
  const published = await getPublishedCatalog({ displayOnly: false });
  const release = await getPublishedRelease();
  const [draftCatalog, publishedCatalog] = await Promise.all([
    withAdminPreviewUrls(draft.catalog),
    published ? withAdminPreviewUrls(published) : Promise.resolve(null),
  ]);
  return {
    needsSeed: !draft.seeded,
    draftCatalog,
    publishedCatalog,
    release: release ? {
      releaseId: release.releaseId || '',
      version: release.version || '',
      publishedAt: release.publishedAt || '',
      publishedBy: release.publishedBy || '',
      categoryCount: release.categoryCount || 0,
      styleCount: release.styleCount || 0,
    } : null,
  };
}

module.exports = {
  archiveCategory,
  archiveStyle,
  deleteStyle,
  getPublishedDisplayCatalog,
  getPublishedStyle,
  listAdminCatalog,
  publishCatalog,
  publishStyle,
  saveCategory,
  saveStyle,
  seedFromCode,
  styleDisplayName,
  uploadAsset,
};
