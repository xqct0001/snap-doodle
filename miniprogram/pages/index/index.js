const api = require('../../utils/api');
const auth = require('../../utils/auth');
const styleCatalog = require('../../utils/styleCatalog');
const localJobs = require('../../utils/localJobs');
const localFiles = require('../../utils/localFiles');
const { flattenStyles, getCategoryDisplayName } = require('../../utils/styleUtils');
const { resolveStylePreviewImages } = require('../../utils/stylePreviewCache');

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const PREVIEW_BATCH_LIMIT = 30;
const HIDDEN_CATEGORY_IDS = ['infographic', 'magazine'];
const FALLBACK_MODELS = [
  { id: 'cx/gpt-5.5-image', label: 'gpt-5.5-image' },
  { id: 'cx/gpt-5.4-image', label: 'gpt-5.4-image' },
  { id: 'cx/gpt-5.3-image', label: 'gpt-5.3-image' },
  { id: 'cx/gpt-5.2-image', label: 'gpt-5.2-image' },
];
const ASPECT_RATIO_OPTIONS = [
  { id: 'auto', short: 'AUTO', label: '智能' },
  { id: '1:1', short: '1:1', label: '方图' },
  { id: '3:4', short: '3:4', label: '竖图' },
  { id: '4:5', short: '4:5', label: '小红书' },
  { id: '9:16', short: '9:16', label: '手机竖屏' },
  { id: '16:9', short: '16:9', label: '横屏' },
  { id: '4:3', short: '4:3', label: '横图' },
  { id: '5:4', short: '5:4', label: '宽图' },
];
const IMAGE_CONTROL_OPTIONS = [
  { id: 'balanced', label: '平衡改造', desc: '保留主体，允许换背景和画风' },
  { id: 'strict', label: '锁定原图', desc: '尽量稳定人物、构图和主要物体' },
  { id: 'loose', label: '自由发挥', desc: '参考照片大方向，允许更强创意变化' },
];
const QUALITY_OPTIONS = [
  { id: 'high', short: 'HIGH', label: '高清' },
  { id: 'medium', short: 'MED', label: '标准' },
  { id: 'auto', short: 'AUTO', label: '自动' },
  { id: 'low', short: 'LOW', label: '轻量' },
];
const IMAGE_DETAIL_OPTIONS = [
  { id: 'high', short: 'HIGH', label: '高清' },
  { id: 'auto', short: 'AUTO', label: '自动' },
  { id: 'low', short: 'LOW', label: '轻量' },
];
const STYLE_PREVIEW_RATIOS = {
  vhs: 0.75,
  'aaa-game-landscape': 0.62,
  'manga-aura-portrait': 1,
  ghibli: 0.72,
  'mini-me': 1,
  'minimal-diptych-sticker': 1.18,
  'manga-panel': 1.32,
  'sticker-pack': 1.28,
  'color-doodle-portrait': 1,
  'milan-chibi-scrapbook': 1.34,
  'magazine-vogue': 1.34,
  'magazine-korean': 1.26,
  lookbook: 1.22,
  polaroid: 1.18,
  scrapbook: 1.3,
  'doodle-poetic': 1.28,
  'doodle-playful': 1.16,
  'macaron-doodle': 1.24,
  'ms-paint': 1,
};

function previewRatioFor(style, ratioMap = {}) {
  if (!style || !style.styleId) return 1.22;
  if (ratioMap[style.styleId]) return ratioMap[style.styleId];
  return STYLE_PREVIEW_RATIOS[style.styleId] || 1.22;
}

function decorateStyle(style, ratioMap = {}) {
  const ratio = previewRatioFor(style, ratioMap);
  const previewHeight = Math.round(344 * ratio);
  return {
    ...style,
    previewHeight,
    previewHeightStyle: `height: ${previewHeight}rpx;`,
  };
}

function displayModelLabel(modelId) {
  return String(modelId || '').replace(/^cx\//, '');
}

function pickOption(options, id) {
  return options.find((item) => item.id === id) || options[0];
}

function optionIndex(options, id) {
  const index = options.findIndex((item) => item.id === id);
  return index >= 0 ? index : 0;
}

function getRuntimePlatform() {
  try {
    if (typeof __wxConfig !== 'undefined' && __wxConfig && __wxConfig.platform) {
      return __wxConfig.platform;
    }
    if (typeof wx.getDeviceInfo === 'function') {
      const device = wx.getDeviceInfo();
      if (device && device.platform) return device.platform;
    }
    if (typeof wx.getSystemInfoSync === 'function') {
      const system = wx.getSystemInfoSync();
      return system && system.platform ? system.platform : '';
    }
  } catch (_) {}
  return '';
}

function shouldLoadRemoteBootstrap() {
  return getRuntimePlatform() !== 'devtools';
}

function buildWaterfallColumns(styles, ratioMap = {}) {
  const columns = [[], []];
  const heights = [0, 0];
  (styles || []).forEach((style) => {
    const item = decorateStyle(style, ratioMap);
    const target = heights[0] <= heights[1] ? 0 : 1;
    columns[target].push(item);
    heights[target] += item.previewHeight + 142;
  });
  return [
    { columnId: 'left', items: columns[0] },
    { columnId: 'right', items: columns[1] },
  ];
}

function buildViewModel(source, keepSelection = {}) {
  const categories = (source.categories || [])
    .filter((item) => !HIDDEN_CATEGORY_IDS.includes(item.categoryId))
    .filter((item) => item.status !== 'archived')
    .map((item) => ({
      ...item,
      displayName: getCategoryDisplayName(item),
      styles: (item.styles || []).filter((style) => style && style.status !== 'archived'),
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

function mergeCatalogs(baseCatalog, remoteCatalog) {
  const baseCategories = (baseCatalog && baseCatalog.categories) || [];
  const remoteCategories = (remoteCatalog && remoteCatalog.categories) || [];
  if (!remoteCategories.length) return { categories: baseCategories };

  const categoryMap = {};
  baseCategories.forEach((category) => {
    categoryMap[category.categoryId] = {
      ...category,
      styles: [...(category.styles || [])],
    };
  });

  const categories = remoteCategories.map((category) => {
    const existing = categoryMap[category.categoryId] || {};
    const localStylesById = {};
    (existing.styles || []).forEach((style) => {
      if (style && style.styleId) localStylesById[style.styleId] = style;
    });

    return {
      ...(existing || {}),
      ...category,
      styles: (category.styles || [])
        .filter((style) => style && style.styleId)
        .map((style) => ({
          ...(localStylesById[style.styleId] || {}),
          ...style,
          generateCount: Math.max(0, Number(style.generateCount || 0)),
        })),
    };
  });

  return { categories };
}

Page({
  data: {
    viewMode: 'home',
    createMode: 'image',
    imagePath: '',
    imagePrompt: '',
    textPrompt: '',
    selectedStyle: '',
    selectedStyleMeta: null,
    imageModels: FALLBACK_MODELS,
    selectedModel: FALLBACK_MODELS[0].id,
    selectedModelLabel: FALLBACK_MODELS[0].label,
    modelPickerRange: FALLBACK_MODELS.map((item) => item.label),
    creationConfig: null,
    providerLabel: '',
    generationProfileLabel: '',
    modelLoading: false,
    modelError: '',
    categories: [],
    selectedCategory: '',
    allStyles: [],
    filteredStyles: [],
    waterfallColumns: [
      { columnId: 'left', items: [] },
      { columnId: 'right', items: [] },
    ],
    aspectRatioPickerRange: ASPECT_RATIO_OPTIONS.map((item) => item.label),
    selectedAspectRatio: ASPECT_RATIO_OPTIONS[0].id,
    selectedAspectRatioIndex: 0,
    selectedAspectRatioLabel: ASPECT_RATIO_OPTIONS[0].label,
    imageControlOptions: IMAGE_CONTROL_OPTIONS,
    selectedImageControl: IMAGE_CONTROL_OPTIONS[0].id,
    selectedImageControlLabel: IMAGE_CONTROL_OPTIONS[0].label,
    qualityOptions: QUALITY_OPTIONS,
    qualityPickerRange: QUALITY_OPTIONS.map((item) => item.label),
    selectedQuality: QUALITY_OPTIONS[0].id,
    selectedQualityIndex: 0,
    selectedQualityLabel: QUALITY_OPTIONS[0].label,
    imageDetailOptions: IMAGE_DETAIL_OPTIONS,
    imageDetailPickerRange: IMAGE_DETAIL_OPTIONS.map((item) => item.label),
    selectedImageDetail: IMAGE_DETAIL_OPTIONS[0].id,
    selectedImageDetailIndex: 0,
    selectedImageDetailLabel: IMAGE_DETAIL_OPTIONS[0].label,
    loading: false,
  },

  onLoad() {
    const loadRemote = shouldLoadRemoteBootstrap();
    this.loadStyles({ remote: loadRemote });
    this.loadImageModels({ remote: loadRemote });
  },

  scrollTop() {
    wx.pageScrollTo({
      scrollTop: 0,
      duration: 120,
    });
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
      let nextSelectedStyle = selectedStyle;
      let selectedStyleMeta = resolvedAllStyles.find((item) => item.styleId === selectedStyle)
        || resolvedAllStyles.find((item) => item.styleId === viewModel.selectedStyle)
        || null;
      if (this.data.createMode === 'text') {
        nextSelectedStyle = '';
        selectedStyleMeta = null;
      }

      this.setData({
        categories: viewModel.categories,
        allStyles: resolvedAllStyles,
        filteredStyles,
        waterfallColumns: buildWaterfallColumns(filteredStyles, this._previewRatios || {}),
        selectedCategory,
        selectedStyle: nextSelectedStyle,
        selectedStyleMeta,
      });
    };

    const resolvedAllStyles = await resolveStylePreviewImages(viewModel.allStyles, {
      batchLimit: PREVIEW_BATCH_LIMIT,
      onCached: applyResolvedStyles,
    });
    applyResolvedStyles(resolvedAllStyles);
  },

  loadStyles(options = {}) {
    const cacheKey = 'styleCatalogCache:v7';
    const shouldFetchRemote = options.remote !== false;
    this.applyCatalog(styleCatalog);

    try {
      const cached = wx.getStorageSync(cacheKey);
      if (cached && cached.categories && cached.categories.length) {
        this.applyCatalog(cached);
      }
    } catch (_) {}

    if (!shouldFetchRemote) return;

    api.getStyles().then((res) => {
      const categories = res && res.categories && res.categories.length
        ? res.categories
        : styleCatalog.categories;
      const payload = mergeCatalogs(styleCatalog, { categories });
      this.applyCatalog(payload);
      try {
        wx.setStorageSync(cacheKey, payload);
      } catch (_) {}
    }).catch(() => {});
  },

  applyImageModels(models, defaultModel = '') {
    const list = (models && models.length ? models : FALLBACK_MODELS)
      .filter((item) => item && item.id)
      .map((item) => ({
        id: item.id,
        label: displayModelLabel(item.label || item.id),
      }));
    const selectedModel = list.some((item) => item.id === this.data.selectedModel)
      ? this.data.selectedModel
      : (defaultModel && list.some((item) => item.id === defaultModel) ? defaultModel : list[0].id);
    const selected = list.find((item) => item.id === selectedModel) || list[0];
    this.setData({
      imageModels: list,
      selectedModel,
      selectedModelLabel: selected.label,
      modelPickerRange: list.map((item) => item.label),
    });
  },

  loadImageModels(options = {}) {
    const shouldFetchRemote = options.remote !== false;
    this.applyImageModels(FALLBACK_MODELS, FALLBACK_MODELS[0].id);
    if (!shouldFetchRemote) {
      this.setData({ modelLoading: false, modelError: '' });
      return;
    }

    this.setData({ modelLoading: true, modelError: '' });
    api.getCreationConfig().then((res) => {
      this.applyCreationConfig(res || {});
      this.setData({ modelError: '' });
    }).catch((err) => {
      console.warn('[index] load creation config failed', err);
      return api.getImageModels().then((res) => {
        this.applyImageModels(res && res.models, res && res.defaultModel);
        this.setData({ modelError: '' });
      }).catch((fallbackErr) => {
        console.warn('[index] load image models failed', fallbackErr);
        this.setData({ modelError: '' });
      });
    }).finally(() => {
      this.setData({ modelLoading: false });
    });
  },

  applyCreationConfig(config = {}) {
    this.applyImageModels(config.models, config.defaultModel);
    const defaults = (config.uiParams && config.uiParams.defaults) || {};
    const aspectRatio = pickOption(ASPECT_RATIO_OPTIONS, defaults.aspectRatio || this.data.selectedAspectRatio);
    const imageControl = pickOption(IMAGE_CONTROL_OPTIONS, defaults.imageControl || this.data.selectedImageControl);
    const quality = pickOption(QUALITY_OPTIONS, defaults.quality || this.data.selectedQuality);
    const imageDetail = pickOption(IMAGE_DETAIL_OPTIONS, defaults.imageDetail || this.data.selectedImageDetail);
    this.setData({
      creationConfig: config,
      providerLabel: (config.provider && (config.provider.name || config.provider.providerId)) || '',
      generationProfileLabel: (config.generationProfile && (config.generationProfile.name || config.generationProfile.profileId)) || '',
      selectedAspectRatio: aspectRatio.id,
      selectedAspectRatioIndex: optionIndex(ASPECT_RATIO_OPTIONS, aspectRatio.id),
      selectedAspectRatioLabel: aspectRatio.label,
      selectedImageControl: imageControl.id,
      selectedImageControlLabel: imageControl.label,
      selectedQuality: quality.id,
      selectedQualityIndex: optionIndex(QUALITY_OPTIONS, quality.id),
      selectedQualityLabel: quality.label,
      selectedImageDetail: imageDetail.id,
      selectedImageDetailIndex: optionIndex(IMAGE_DETAIL_OPTIONS, imageDetail.id),
      selectedImageDetailLabel: imageDetail.label,
    });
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

  onClearImage() {
    this.setData({ imagePath: '' });
  },

  onSelectCreateMode(e) {
    const mode = e.currentTarget.dataset.mode;
    if (!['image', 'text'].includes(mode)) return;
    if (mode === 'text') {
      this.setData({
        createMode: mode,
        viewMode: 'setup',
        imagePath: '',
        selectedStyle: '',
        selectedStyleMeta: null,
      });
      this.scrollTop();
      return;
    }
    const selectedStyleMeta = this.data.filteredStyles.find((item) => item.styleId === this.data.selectedStyle)
      || this.data.filteredStyles[0]
      || this.data.selectedStyleMeta;
    this.setData({
      createMode: mode,
      viewMode: 'home',
      selectedStyle: selectedStyleMeta ? selectedStyleMeta.styleId : '',
      selectedStyleMeta,
    });
    this.scrollTop();
  },

  onPromptInput(e) {
    const value = e.detail && e.detail.value ? e.detail.value : '';
    const mode = e.currentTarget.dataset.mode;
    if (mode === 'image') {
      this.setData({ imagePrompt: value });
      return;
    }
    this.setData({ textPrompt: value });
  },

  onClearImagePrompt() {
    this.setData({ imagePrompt: '' });
  },

  onClearTextPrompt() {
    this.setData({ textPrompt: '' });
  },

  onModelChange(e) {
    const index = Number(e.detail && e.detail.value ? e.detail.value : 0);
    const model = this.data.imageModels[index] || this.data.imageModels[0];
    if (!model) return;
    this.setData({
      selectedModel: model.id,
      selectedModelLabel: model.label || model.id,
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
      waterfallColumns: buildWaterfallColumns(filteredStyles, this._previewRatios || {}),
    });
  },

  onStyleImageLoad(e) {
    const styleId = e.currentTarget.dataset.id;
    const width = e.detail && e.detail.width ? Number(e.detail.width) : 0;
    const height = e.detail && e.detail.height ? Number(e.detail.height) : 0;
    if (!styleId || !width || !height) return;

    const ratio = Math.max(0.62, Math.min(1.8, height / width));
    this._previewRatios = this._previewRatios || {};
    if (Math.abs((this._previewRatios[styleId] || 0) - ratio) < 0.03) return;

    this._previewRatios[styleId] = ratio;
    this.setData({
      waterfallColumns: buildWaterfallColumns(this.data.filteredStyles, this._previewRatios),
    });
  },

  onStyleImageError(e) {
    const styleId = e.currentTarget.dataset.id;
    if (!styleId) return;

    const allStyles = this.data.allStyles.map((style) => {
      if (style.styleId !== styleId || !style.localPreviewImage || style.previewImage === style.localPreviewImage) {
        return style;
      }
      return { ...style, previewImage: style.localPreviewImage };
    });
    const filteredStyles = allStyles.filter((item) => item.categoryId === this.data.selectedCategory);
    const selectedStyleMeta = allStyles.find((style) => style.styleId === this.data.selectedStyle) || this.data.selectedStyleMeta;
    this.setData({
      allStyles,
      selectedStyleMeta,
      filteredStyles,
      waterfallColumns: buildWaterfallColumns(filteredStyles, this._previewRatios || {}),
    });
  },

  onOpenStyleDetail(e) {
    const id = e.currentTarget.dataset.id;
    const selectedStyleMeta = this.data.allStyles.find((item) => item.styleId === id) || null;
    if (!selectedStyleMeta) return;
    this.setData({
      selectedStyle: id,
      selectedStyleMeta,
      viewMode: 'detail',
    });
    this.scrollTop();
  },

  onBackHome() {
    this.setData({ viewMode: 'home' });
    this.scrollTop();
  },

  onBackToDetail() {
    this.setData({ viewMode: this.data.selectedStyleMeta ? 'detail' : 'home' });
    this.scrollTop();
  },

  onUseStyleWithImage() {
    if (!this.data.selectedStyle) return;
    this.setData({
      createMode: 'image',
      viewMode: 'setup',
    });
    this.scrollTop();
  },

  onUseStyleWithText() {
    this.setData({
      createMode: 'text',
      viewMode: 'setup',
      imagePath: '',
      selectedStyle: '',
      selectedStyleMeta: null,
    });
    this.scrollTop();
  },

  onAspectRatioPickerChange(e) {
    const index = Number(e.detail && e.detail.value ? e.detail.value : 0);
    const option = ASPECT_RATIO_OPTIONS[index] || ASPECT_RATIO_OPTIONS[0];
    this.setData({
      selectedAspectRatio: option.id,
      selectedAspectRatioIndex: index,
      selectedAspectRatioLabel: option.label,
    });
  },

  onSelectImageControl(e) {
    const id = e.currentTarget.dataset.id;
    const option = pickOption(IMAGE_CONTROL_OPTIONS, id);
    this.setData({
      selectedImageControl: option.id,
      selectedImageControlLabel: option.label,
    });
  },

  onSelectQuality(e) {
    const id = e.currentTarget.dataset.id;
    const option = pickOption(QUALITY_OPTIONS, id);
    this.setData({
      selectedQuality: option.id,
      selectedQualityIndex: optionIndex(QUALITY_OPTIONS, option.id),
      selectedQualityLabel: option.label,
    });
  },

  onQualityPickerChange(e) {
    const index = Number(e.detail && e.detail.value ? e.detail.value : 0);
    const option = QUALITY_OPTIONS[index] || QUALITY_OPTIONS[0];
    this.setData({
      selectedQuality: option.id,
      selectedQualityIndex: index,
      selectedQualityLabel: option.label,
    });
  },

  onSelectImageDetail(e) {
    const id = e.currentTarget.dataset.id;
    const option = pickOption(IMAGE_DETAIL_OPTIONS, id);
    this.setData({
      selectedImageDetail: option.id,
      selectedImageDetailIndex: optionIndex(IMAGE_DETAIL_OPTIONS, option.id),
      selectedImageDetailLabel: option.label,
    });
  },

  onImageDetailPickerChange(e) {
    const index = Number(e.detail && e.detail.value ? e.detail.value : 0);
    const option = IMAGE_DETAIL_OPTIONS[index] || IMAGE_DETAIL_OPTIONS[0];
    this.setData({
      selectedImageDetail: option.id,
      selectedImageDetailIndex: index,
      selectedImageDetailLabel: option.label,
    });
  },

  async onGenerate() {
    const {
      createMode,
      imagePath,
      imagePrompt,
      textPrompt,
      selectedStyle,
      selectedModel,
      selectedAspectRatio,
      selectedImageControl,
      selectedQuality,
      selectedImageDetail,
      loading,
      selectedStyleMeta,
    } = this.data;
    const prompt = String((createMode === 'image' ? imagePrompt : textPrompt) || '').trim();
    if (createMode === 'image' && !imagePath) {
      wx.showToast({ title: '请先选择照片', icon: 'none' });
      return;
    }
    if (createMode === 'text' && !prompt) {
      wx.showToast({ title: '请先输入画面内容', icon: 'none' });
      return;
    }
    if (createMode === 'image' && !selectedStyle) {
      wx.showToast({ title: '请先选择灵感卡', icon: 'none' });
      return;
    }
    if (!selectedModel || loading) return;

    this.setData({ loading: true });

    try {
      await auth.ensureLogin();
      const originalLocalPath = createMode === 'image' && imagePath
        ? await localFiles.persistTempFile(imagePath, 'source')
        : '';
      localJobs.createJob({
        createMode,
        styleId: createMode === 'image' ? selectedStyle : '',
        styleName: createMode === 'image' && selectedStyleMeta ? selectedStyleMeta.displayName : '',
        prompt,
        modelId: selectedModel,
        aspectRatio: selectedAspectRatio,
        imageControl: createMode === 'image' ? selectedImageControl : '',
        quality: selectedQuality,
        background: 'auto',
        imageDetail: selectedImageDetail,
        originalFileId: '',
        previewPath: originalLocalPath,
        localFilePath: originalLocalPath,
        originalLocalPath,
        resultLocalPath: '',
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
