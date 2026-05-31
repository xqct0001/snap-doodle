const styleCatalog = require('./styleCatalog');
const { buildStyleCoverFileId, buildLocalStyleCoverPath } = require('./styleAssets');

const CATEGORY_LABELS = {
  doodle: '涂鸦手写',
  film: '胶片复古',
  toy: '潮玩贴纸',
  portrait: '动漫漫画',
  creative: '创意玩法',
};

function buildPreviewStyle(theme = {}) {
  const start = theme.start || '#FFE0EC';
  const end = theme.end || '#FFF6FA';
  const accent = theme.accent || '#FF6B9D';
  return `background: linear-gradient(135deg, ${start}, ${end}); border-color: ${accent};`;
}

function getCategoryLabel(categoryId) {
  return CATEGORY_LABELS[categoryId] || categoryId || '风格';
}

function getCategoryDisplayName(category) {
  if (category && category.name) {
    if (category.name.zh) return category.name.zh;
    if (category.name.en) return category.name.en;
  }
  return getCategoryLabel(category && category.categoryId);
}

function getDisplayName(rawStyle) {
  if (rawStyle && rawStyle.name) {
    if (rawStyle.name.zh) return rawStyle.name.zh;
    if (rawStyle.name.en) return rawStyle.name.en;
  }
  return rawStyle.styleId || '未命名风格';
}

function buildPromptSummary(displayName, categoryLabel, allowText) {
  if (allowText) {
    return `${displayName}适合做${categoryLabel}方向的创作，支持文字排版和画面风格一起生成。`;
  }
  return `${displayName}适合做${categoryLabel}方向的生成，整体更偏纯画面表达，适合直接出图。`;
}

function normalizeStyleForDisplay(category, rawStyle) {
  const explicitCoverImage = rawStyle.coverImage || rawStyle.coverImageUrl || '';
  const fallbackCoverImage = buildStyleCoverFileId(rawStyle.styleId);
  const coverImage = explicitCoverImage || fallbackCoverImage;
  const localPreviewImage = buildLocalStyleCoverPath(rawStyle.styleId);
  const sampleImages = Array.isArray(rawStyle.sampleImages) && rawStyle.sampleImages.length
    ? rawStyle.sampleImages
    : (coverImage ? [coverImage] : []);
  const previewImage = localPreviewImage || explicitCoverImage || sampleImages[0] || fallbackCoverImage;
  const previewTheme = rawStyle.previewTheme || {};
  const categoryLabel = getCategoryDisplayName(category);
  const displayName = getDisplayName(rawStyle);
  const allowText = rawStyle.allowText === true;
  const promptSummary = buildPromptSummary(displayName, categoryLabel, allowText);
  const status = rawStyle.status || 'active';
  const generateCount = Math.max(0, Number(rawStyle.generateCount || 0));

  return {
    styleId: rawStyle.styleId,
    categoryId: category.categoryId,
    categoryName: categoryLabel,
    categoryIcon: category.icon || '',
    displayName,
    description: rawStyle.description || '',
    promptSummary: rawStyle.promptSummary || promptSummary,
    displayTag: categoryLabel,
    generateCount,
    displayTags: [],
    suitableFor: [],
    coverImage,
    sampleImages,
    previewImage,
    localPreviewImage,
    previewTheme,
    previewStyle: buildPreviewStyle(previewTheme),
    allowText,
    textPolicyLabel: allowText ? '支持文字' : '纯视觉',
    preserveIdentity: rawStyle.preserveIdentity !== false,
    version: rawStyle.version || '1.0.0',
    updatedAt: rawStyle.updatedAt || '',
    status,
    statusLabel: status === 'active' ? '启用中' : status === 'archived' ? '已归档' : status,
  };
}

const STYLE_NAME_MAP = styleCatalog.categories.reduce((acc, category) => {
  (category.styles || []).forEach((style) => {
    acc[style.styleId] = getDisplayName(style);
  });
  return acc;
}, {});

function flattenStyles(categories) {
  const styles = [];
  (categories || []).forEach((category) => {
    (category.styles || []).forEach((rawStyle) => {
      styles.push(normalizeStyleForDisplay(category, rawStyle));
    });
  });
  return styles;
}

module.exports = {
  CATEGORY_LABELS,
  STYLE_NAME_MAP,
  buildPreviewStyle,
  flattenStyles,
  getCategoryDisplayName,
  getCategoryLabel,
  normalizeStyleForDisplay,
};
