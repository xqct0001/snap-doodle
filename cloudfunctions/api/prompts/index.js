const doodle = require('./doodle');
const film = require('./film');
const toy = require('./toy');
const portrait = require('./portrait');
const creative = require('./creative');
const magazine = require('./magazine');
const infographic = require('./infographic');
const { applyStyleMetadata } = require('./metadata');

const categoriesMeta = [
  { categoryId: 'doodle', name: { zh: '涂鸦手写' }, icon: 'DO', sortOrder: 1 },
  { categoryId: 'toy', name: { zh: '潮玩贴纸' }, icon: 'TY', sortOrder: 2 },
  { categoryId: 'portrait', name: { zh: '动漫漫画' }, icon: 'AN', sortOrder: 3 },
  { categoryId: 'creative', name: { zh: '创意玩法' }, icon: 'CR', sortOrder: 4 },
  { categoryId: 'film', name: { zh: '胶片复古' }, icon: 'FM', sortOrder: 5 },
  { categoryId: 'magazine', name: { zh: '杂志排版' }, icon: 'MG', sortOrder: 6 },
  { categoryId: 'infographic', name: { zh: '信息图卡' }, icon: 'IF', sortOrder: 7 },
];

const rawStyles = [
  ...doodle,
  ...film,
  ...toy,
  ...portrait,
  ...creative,
  ...magazine,
  ...infographic,
];

function normalizePromptTemplate(style) {
  const promptTemplate = style.promptTemplate || {};
  return {
    system: promptTemplate.system || '',
    user: promptTemplate.user || '',
    negativeHints: Array.isArray(promptTemplate.negativeHints) ? promptTemplate.negativeHints : [],
  };
}

function normalizeStyle(style) {
  const withMeta = applyStyleMetadata(style);
  const promptTemplate = normalizePromptTemplate(withMeta);
  const lifecycle = {
    status: withMeta.status || 'active',
    owner: withMeta.owner || 'snapdoodle',
    createdAt: withMeta.createdAt || withMeta.updatedAt || '',
    updatedAt: withMeta.updatedAt || '',
    archivedAt: withMeta.archivedAt || '',
    archivedReason: withMeta.archivedReason || '',
    replacedBy: withMeta.replacedBy || '',
  };

  return {
    ...withMeta,
    promptTemplate,
    prompt: {
      ...promptTemplate,
      version: withMeta.version || '1.0.0',
      summary: withMeta.promptSummary || withMeta.description || '',
    },
    runtime: {
      modelPrefer: withMeta.modelPrefer || 'gpt-image-2',
      params: withMeta.params || {},
      allowText: withMeta.allowText === true,
      preserveIdentity: withMeta.preserveIdentity !== false,
    },
    display: {
      name: withMeta.name || {},
      description: withMeta.description || '',
      tags: Array.isArray(withMeta.tags) ? withMeta.tags : [],
      suitableFor: Array.isArray(withMeta.suitableFor) ? withMeta.suitableFor : [],
      coverImage: withMeta.coverImage || '',
      sampleImages: Array.isArray(withMeta.sampleImages) ? withMeta.sampleImages : [],
      promptSummary: withMeta.promptSummary || withMeta.description || '',
      previewTheme: withMeta.previewTheme || {},
    },
    lifecycle,
    isActive: lifecycle.status === 'active',
    status: lifecycle.status,
  };
}

const allStyles = rawStyles.map(normalizeStyle);

function sortStyles(styles) {
  return [...styles].sort((a, b) => {
    if ((b.priority || 0) !== (a.priority || 0)) return (b.priority || 0) - (a.priority || 0);
    return String(a.styleId || '').localeCompare(String(b.styleId || ''));
  });
}

function isVisibleStyle(style, options = {}) {
  if (options.includeArchived) return true;
  return style.status === 'active';
}

function shapeDisplayStyle(style) {
  return {
    styleId: style.styleId,
    name: style.name,
    categoryId: style.categoryId,
    priority: style.priority || 0,
    tags: style.display.tags,
    suitableFor: style.display.suitableFor,
    description: style.display.description,
    promptSummary: style.display.promptSummary,
    coverImage: style.display.coverImage,
    sampleImages: style.display.sampleImages,
    previewTheme: style.display.previewTheme,
    allowText: style.runtime.allowText,
    preserveIdentity: style.runtime.preserveIdentity,
    version: style.version || '1.0.0',
    updatedAt: style.lifecycle.updatedAt,
    status: style.lifecycle.status,
  };
}

function shapeCategory(meta, styles) {
  return {
    categoryId: meta.categoryId,
    name: meta.name,
    icon: meta.icon,
    sortOrder: meta.sortOrder,
    styles,
  };
}

function buildCategories(styles, shapeFn) {
  return categoriesMeta
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((meta) => {
      const items = sortStyles(
        styles.filter((style) => style.categoryId === meta.categoryId)
      ).map(shapeFn);
      return shapeCategory(meta, items);
    })
    .filter((category) => category.styles.length > 0);
}

function getStyle(styleId, options = {}) {
  const style = allStyles.find((item) => item.styleId === styleId) || null;
  if (!style) return null;
  if (!isVisibleStyle(style, options)) return null;
  return style;
}

function getAllStyles(options = {}) {
  const visibleStyles = allStyles.filter((style) => isVisibleStyle(style, options));
  return {
    categories: buildCategories(visibleStyles, (style) => style),
  };
}

function getDisplayCatalog(options = {}) {
  const visibleStyles = allStyles.filter((style) => isVisibleStyle(style, options));
  return {
    categories: buildCategories(visibleStyles, shapeDisplayStyle),
  };
}

function getCategories() {
  return categoriesMeta.slice().sort((a, b) => a.sortOrder - b.sortOrder);
}

module.exports = {
  getStyle,
  getAllStyles,
  getDisplayCatalog,
  getCategories,
};
