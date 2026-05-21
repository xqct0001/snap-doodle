const api = require('../../utils/api');
const auth = require('../../utils/auth');
const styleCatalog = require('../../utils/styleCatalog');
const localJobs = require('../../utils/localJobs');
const { flattenStyles, getCategoryLabel } = require('../../utils/styleUtils');
const { resolveStylePreviewImages } = require('../../utils/stylePreviewCache');

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const PREVIEW_BATCH_LIMIT = 30;

function buildViewModel(source, keepSelection = {}) {
  const categories = (source.categories || []).map((item) => ({
    ...item,
    displayName: getCategoryLabel(item.categoryId),
  }));
  const allStyles = flattenStyles(categories);
  const availableCategoryIds = categories.map((item) => item.categoryId);
  const selectedCategory = availableCategoryIds.includes(keepSelection.selectedCategory)
    ? keepSelection.selectedCategory
    : (categories[0] ? categories[0].categoryId : '');
  const filteredStyles = allStyles.filter((item) => item.categoryId === selectedCategory);
  const availableStyleIds = filteredStyles.map((item) => item.styleId);
  const selectedStyle = availableStyleIds.includes(keepSelection.selectedStyle)
    ? keepSelection.selectedStyle
    : (filteredStyles[0] ? filteredStyles[0].styleId : '');

  return {
    categories,
    allStyles,
    filteredStyles,
    selectedCategory,
    selectedStyle,
    selectedStyleMeta: allStyles.find((item) => item.styleId === selectedStyle) || null,
  };
}

Page({
  data: {
    imagePath: '',
    selectedStyle: '',
    selectedStyleMeta: null,
    categories: [],
    selectedCategory: '',
    allStyles: [],
    filteredStyles: [],
    loading: false,
  },

  onLoad() {
    this.loadStyles();
  },

  async applyCatalog(catalog) {
    const viewModel = buildViewModel(catalog, {
      selectedCategory: this.data.selectedCategory,
      selectedStyle: this.data.selectedStyle,
    });
    const applySeq = (this._styleApplySeq || 0) + 1;
    this._styleApplySeq = applySeq;

    const applyResolvedStyles = (resolvedAllStyles) => {
      if (applySeq !== this._styleApplySeq) return;
      const categoryIds = viewModel.categories.map((item) => item.categoryId);
      const selectedCategory = categoryIds.includes(this.data.selectedCategory)
        ? this.data.selectedCategory
        : viewModel.selectedCategory;
      const filteredStyles = resolvedAllStyles.filter((item) => item.categoryId === selectedCategory);
      const filteredStyleIds = filteredStyles.map((item) => item.styleId);
      const selectedStyle = filteredStyleIds.includes(this.data.selectedStyle)
        ? this.data.selectedStyle
        : (filteredStyles[0] ? filteredStyles[0].styleId : viewModel.selectedStyle);
      const selectedStyleMeta = resolvedAllStyles.find((item) => item.styleId === selectedStyle) || null;

      this.setData({
        categories: viewModel.categories,
        allStyles: resolvedAllStyles,
        filteredStyles,
        selectedCategory,
        selectedStyle,
        selectedStyleMeta,
      });
    };

    const resolvedAllStyles = await resolveStylePreviewImages(viewModel.allStyles, {
      batchLimit: PREVIEW_BATCH_LIMIT,
      onCached: applyResolvedStyles,
    });
    applyResolvedStyles(resolvedAllStyles);
  },

  loadStyles() {
    const cacheKey = 'styleCatalogCache';
    this.applyCatalog(styleCatalog);

    try {
      const cached = wx.getStorageSync(cacheKey);
      if (cached && cached.categories && cached.categories.length) {
        this.applyCatalog(cached);
      }
    } catch (_) {}

    api.getStyles().then((res) => {
      const categories = res && res.categories && res.categories.length
        ? res.categories
        : styleCatalog.categories;
      const payload = { categories };
      this.applyCatalog(payload);
      try {
        wx.setStorageSync(cacheKey, payload);
      } catch (_) {}
    }).catch(() => {});
  },

  onChooseImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0];
        if (!file) return;

        if (file.size > MAX_IMAGE_BYTES) {
          wx.showToast({
            title: '请选择 10MB 以内图片',
            icon: 'none',
            duration: 2500,
          });
          return;
        }

        this.setData({ imagePath: file.tempFilePath });
      },
    });
  },

  onSelectCategory(e) {
    const id = e.currentTarget.dataset.id;
    const filteredStyles = this.data.allStyles.filter((item) => item.categoryId === id);
    const selectedStyleMeta = filteredStyles[0] || null;
    this.setData({
      selectedCategory: id,
      selectedStyle: selectedStyleMeta ? selectedStyleMeta.styleId : '',
      selectedStyleMeta,
      filteredStyles,
    });
  },

  onSelectStyle(e) {
    const id = e.currentTarget.dataset.id;
    const selectedStyleMeta = this.data.allStyles.find((item) => item.styleId === id) || null;
    this.setData({
      selectedStyle: id,
      selectedStyleMeta,
    });
  },

  async onGenerate() {
    const { imagePath, selectedStyle, loading } = this.data;
    if (!imagePath || !selectedStyle || loading) return;

    this.setData({ loading: true });

    try {
      await auth.ensureLogin();
      localJobs.createJob({
        styleId: selectedStyle,
        originalFileId: '',
        previewPath: imagePath,
        localFilePath: imagePath,
        resultFileId: '',
        jobId: '',
        uploadTicket: '',
        status: 'PENDING',
        retryCount: 0,
        errorMessage: '',
      });

      getApp().globalData.historyNeedsRefresh = true;
      wx.switchTab({ url: '/pages/history/history' });
    } catch (err) {
      console.warn('[index] login before generate failed', err);
      wx.showToast({ title: '请先登录后再生成', icon: 'none' });
      wx.navigateTo({ url: '/pages/login/login' });
    } finally {
      this.setData({ loading: false });
    }
  },
});
