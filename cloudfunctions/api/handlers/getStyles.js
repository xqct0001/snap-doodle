const prompts = require('../prompts');
const { getStyleUsageStats } = require('./styleStats');
const { getPublishedDisplayCatalog } = require('./styleAdminStore');

module.exports = async () => {
  const catalog = await getPublishedDisplayCatalog() || prompts.getDisplayCatalog();
  const styleIds = [];
  (catalog.categories || []).forEach((category) => {
    (category.styles || []).forEach((style) => {
      if (style && style.styleId) styleIds.push(style.styleId);
    });
  });

  const usageStats = await getStyleUsageStats(styleIds);
  return {
    ...catalog,
    categories: (catalog.categories || []).map((category) => ({
      ...category,
      styles: (category.styles || [])
        .map((style) => ({
          ...style,
          generateCount: Math.max(0, Number(usageStats[style.styleId] || 0)),
        })),
    })),
  };
};
