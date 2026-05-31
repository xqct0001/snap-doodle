(function () {
  const DEFAULT_ENV_ID = 'cloud1-d0ga0f2se408e0548';
  const DEFAULT_API_URL = 'https://cloud1-d0ga0f2se408e0548-1433314568.ap-shanghai.app.tcloudbase.com/snapdoodle-admin-api';
  const SETTINGS_KEY = 'snapdoodle-admin-settings-v3';
  const LEGACY_SETTINGS_KEY = 'snapdoodle-admin-settings-v2';
  const TOKEN_SESSION_KEY = 'snapdoodle-admin-token';
  const MAX_ADMIN_JSON_BODY_BYTES = 96 * 1024;
  const DRAFT_AI_IMAGE_MAX_BYTES = 48 * 1024;
  const ADMIN_REQUEST_TIMEOUT_MS = 15000;
  const GENERATION_PROTOCOLS = {
    'openai-images-json': {
      label: 'OpenAI / 9Router 图片 JSON',
      family: 'OpenAI 兼容',
      adapterStatus: 'supported',
      endpointPath: '/images/generations',
      description: '当前已接入云函数运行适配器，适合 9Router 和 OpenAI 兼容图片接口。',
    },
    'dashscope-wanx-image': {
      label: '通义万相图片接口',
      family: '国内模型',
      adapterStatus: 'planned',
      endpointPath: '/api/v1/services/aigc/image-generation/generation',
      description: '请求参数、任务轮询和结果解析需要独立适配，不能直接复用 OpenAI Images JSON。',
    },
    'custom-http-json': {
      label: '自定义 HTTP JSON 图片接口',
      family: '自定义',
      adapterStatus: 'planned',
      endpointPath: '/images/generations',
      description: '用于后续接入非 OpenAI 兼容供应商，需要单独定义请求体映射和响应解析。',
    },
  };

  const VIEW_META = {
    overview: ['统一管理系统', '灵感卡、用户、额度、生成记录、支付骨架和 AI 分析预留集中管理。'],
    catalog: ['灵感卡管理', '管理小程序首页灵感卡，发布后小程序读取最新目录。'],
    users: ['用户管理', '查看用户额度、活跃和生成概况，并可通过审计流水调整额度。'],
    credits: ['额度流水', '追踪初始化、消耗、退款、恢复和后台调整。'],
    jobs: ['生成记录', '按用户、状态、风格查看文生图和图生图任务。'],
    payments: ['支付/套餐', '先搭建套餐、订单、支付事件的数据骨架，真实微信支付后续接入。'],
    models: ['模型管理', '分开管理供应商连接、模型清单和接口模板，避免把某个中转站的请求参数写死在前台或供应商配置里。'],
    analytics: ['AI 分析', '统计风格生成、模型使用、状态分布，并预留 AI 洞察接口。'],
    audit: ['审计', '记录后台关键写操作，便于后续追责和回滚判断。'],
  };

  const state = {
    envId: DEFAULT_ENV_ID,
    apiUrl: DEFAULT_API_URL,
    token: '',
    activeView: 'overview',
    catalog: null,
    release: null,
    currentCategoryId: '',
    currentStyleId: '',
    activeCatalogTab: 'category',
    styleStatusFilter: 'all',
    creatingStyleDraft: false,
    overview: null,
    users: [],
    userDetail: null,
    creditLogs: [],
    jobs: [],
    paymentStatus: null,
    plans: [],
    orders: [],
    modelProviders: [],
    activeModelProvider: null,
    generationProfiles: [],
    activeGenerationProfile: null,
    analytics: null,
    auditLogs: [],
    assetUrlMap: {},
    pendingDraftAsset: null,
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const byId = (id) => document.getElementById(id);
  const toast = byId('toast');
  const categoryForm = byId('categoryForm');
  const styleForm = byId('styleForm');
  const planForm = byId('planForm');
  const modelProviderForm = byId('modelProviderForm');
  const generationProfileForm = byId('generationProfileForm');

  function normalizeApiUrl(value) {
    const next = String(value || '').trim();
    if (!next || next === 'api') return DEFAULT_API_URL;
    return next;
  }

  function setInputValue(id, value) {
    const input = byId(id);
    if (input) input.value = value;
  }

  function inputValue(id) {
    const input = byId(id);
    return input ? input.value.trim() : '';
  }

  function syncSettingsInputs() {
    setInputValue('loginEnvIdInput', state.envId);
    setInputValue('loginApiInput', state.apiUrl);
    setInputValue('loginTokenInput', state.token);
    setInputValue('envIdInput', state.envId);
    setInputValue('functionInput', state.apiUrl);
    setInputValue('tokenInput', state.token);
  }

  function showToast(message, isError) {
    toast.textContent = message;
    toast.classList.toggle('error', !!isError);
    toast.hidden = false;
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => {
      toast.hidden = true;
    }, isError ? 5600 : 2800);
  }

  function setBusy(busy) {
    document.body.classList.toggle('busy', busy);
  }

  async function handle(work, successMessage) {
    try {
      setBusy(true);
      const result = await work();
      if (successMessage) showToast(successMessage);
      return result;
    } catch (err) {
      showToast(err && err.message ? err.message : String(err || '操作失败'), true);
      return null;
    } finally {
      setBusy(false);
    }
  }

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || localStorage.getItem(LEGACY_SETTINGS_KEY) || '{}');
      state.envId = saved.envId || DEFAULT_ENV_ID;
      state.apiUrl = normalizeApiUrl(saved.apiUrl || saved.functionName);
      state.token = sessionStorage.getItem(TOKEN_SESSION_KEY) || '';
    } catch (_) {}
    syncSettingsInputs();
  }

  function saveSettings() {
    state.envId = inputValue('loginEnvIdInput') || inputValue('envIdInput') || DEFAULT_ENV_ID;
    state.apiUrl = normalizeApiUrl(inputValue('loginApiInput') || inputValue('functionInput'));
    state.token = inputValue('loginTokenInput') || inputValue('tokenInput');
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      envId: state.envId,
      apiUrl: state.apiUrl,
    }));
    sessionStorage.setItem(TOKEN_SESSION_KEY, state.token);
    syncSettingsInputs();
    showToast('连接信息已保存');
  }

  function showLogin() {
    byId('loginView').classList.remove('hidden');
    byId('appShell').classList.add('hidden');
    document.body.dataset.auth = 'login';
  }

  function showApp() {
    byId('loginView').classList.add('hidden');
    byId('appShell').classList.remove('hidden');
    document.body.dataset.auth = 'app';
    syncSettingsInputs();
  }

  async function login() {
    saveSettings();
    state.overview = await callAdmin('getOverview');
    showApp();
    setView('overview');
  }

  function logout() {
    state.token = '';
    byId('loginTokenInput').value = '';
    sessionStorage.removeItem(TOKEN_SESSION_KEY);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      envId: state.envId || DEFAULT_ENV_ID,
      apiUrl: state.apiUrl || DEFAULT_API_URL,
    }));
    showLogin();
  }

  async function callAdmin(adminAction, payload) {
    if (!state.token) throw new Error('请先填写管理令牌');
    const requestBody = JSON.stringify({
      action: 'admin',
      adminAction,
      token: state.token,
      ...(payload || {}),
    });
    const bodyBytes = new TextEncoder().encode(requestBody).length;
    if (bodyBytes > MAX_ADMIN_JSON_BODY_BYTES) {
      throw new Error('请求内容超过 CloudBase HTTP 云函数 100KB 限制，请压缩图片或换小图后重试');
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), ADMIN_REQUEST_TIMEOUT_MS)
      : null;
    let response;
    try {
      response = await fetch(state.apiUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: requestBody,
        signal: controller ? controller.signal : undefined,
      });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('后台接口请求超时，请检查网络或云函数状态后重试');
      }
      throw err;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
    let body = null;
    try {
      body = await response.json();
    } catch (_) {}
    if (!response.ok) {
      throw new Error((body && body.message) || `接口请求失败：HTTP ${response.status}`);
    }
    if (!body || body.code !== 0) {
      throw new Error((body && body.message) || '后台接口调用失败');
    }
    return body.data;
  }

  function setView(view) {
    state.activeView = view;
    document.body.dataset.view = view;
    $$('.view').forEach((item) => item.classList.toggle('active', item.id === `view-${view}`));
    $$('.nav-item').forEach((item) => item.classList.toggle('active', item.dataset.view === view));
    byId('pageTitle').textContent = VIEW_META[view][0];
    byId('pageSubtitle').textContent = VIEW_META[view][1];
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    loadActiveView();
  }

  function loadActiveView() {
    return handle(async () => {
      if (!state.token) return;
      if (state.activeView === 'overview') await loadOverview();
      if (state.activeView === 'catalog') await refreshCatalog();
      if (state.activeView === 'users') await loadUsers();
      if (state.activeView === 'credits') await loadCreditLogs();
      if (state.activeView === 'jobs') await loadJobs();
      if (state.activeView === 'payments') await loadPayments();
      if (state.activeView === 'models') await loadModelProviders();
      if (state.activeView === 'analytics') await loadAnalytics();
      if (state.activeView === 'audit') await loadAuditLogs();
    });
  }

  function categories() {
    return (state.catalog && state.catalog.categories) || [];
  }

  function selectedCategory() {
    return categories().find((item) => item.categoryId === state.currentCategoryId) || categories()[0] || null;
  }

  function selectedStyle() {
    if (state.creatingStyleDraft) return null;
    const category = selectedCategory();
    const style = category && (category.styles || []).find((item) => item.styleId === state.currentStyleId);
    if (state.activeCatalogTab === 'style'
      && state.styleStatusFilter !== 'all'
      && style
      && styleStatus(style) !== state.styleStatusFilter) {
      return null;
    }
    return style || null;
  }

  function allStyles() {
    return categories().flatMap((category) => category.styles || []);
  }

  function styleStatus(style) {
    const status = String((style && style.status) || 'active');
    return ['active', 'draft', 'archived'].includes(status) ? status : 'active';
  }

  function styleStatusLabel(status) {
    if (status === 'draft') return '未上架';
    if (status === 'archived') return '已下架';
    return '已上架';
  }

  function styleStatusCounts(styles = allStyles()) {
    return styles.reduce((acc, style) => {
      acc[styleStatus(style)] += 1;
      return acc;
    }, { active: 0, draft: 0, archived: 0 });
  }

  function filterStyles(styles = []) {
    const filter = state.styleStatusFilter || 'all';
    if (filter === 'all') return styles;
    return styles.filter((style) => styleStatus(style) === filter);
  }

  function categoryName(category) {
    if (!category) return '';
    return (category.name && (category.name.zh || category.name.en)) || category.categoryId || '';
  }

  function styleName(style) {
    if (!style) return '';
    return (style.name && (style.name.zh || style.name.en)) || style.styleId || '';
  }

  function lines(value) {
    if (Array.isArray(value)) return value.join('\n');
    return String(value || '');
  }

  function lineArray(value) {
    return String(value || '')
      .split(/[\n,，、]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  async function refreshCatalog() {
    const data = await callAdmin('listCatalog');
    state.catalog = data.draftCatalog || { categories: [] };
    state.release = data.release || null;
    syncAssetUrlMap(state.catalog);
    const first = categories()[0];
    state.currentCategoryId = state.currentCategoryId || (first && first.categoryId) || '';
    const category = selectedCategory();
    state.currentStyleId = state.currentStyleId || (category && category.styles && category.styles[0] && category.styles[0].styleId) || '';
    renderCatalog();
    showToast(data.needsSeed ? '已读取代码版目录，请先导入代码版建立草稿。' : '目录已刷新');
  }

  function syncAssetUrlMap(catalog) {
    ((catalog && catalog.categories) || []).forEach((category) => {
      (category.styles || []).forEach((style) => {
        if (style.coverImage && style.coverImageUrl) state.assetUrlMap[style.coverImage] = style.coverImageUrl;
        (style.sampleImages || []).forEach((fileId, index) => {
          const url = style.sampleImageUrls && style.sampleImageUrls[index];
          if (fileId && url) state.assetUrlMap[fileId] = url;
        });
      });
    });
  }

  function renderCatalog() {
    const firstCategory = categories()[0];
    if (!state.currentCategoryId && firstCategory) state.currentCategoryId = firstCategory.categoryId;
    const category = selectedCategory();
    const visibleStyles = category ? filterStyles(category.styles || []) : [];
    if (!state.creatingStyleDraft && category && (!state.currentStyleId || !visibleStyles.some((style) => style.styleId === state.currentStyleId))) {
      state.currentStyleId = (visibleStyles[0] && visibleStyles[0].styleId) || '';
    }
    const counts = styleStatusCounts();
    byId('draftCategoryCount').textContent = String(categories().length);
    byId('draftStyleCount').textContent = String(allStyles().length);
    byId('activeStyleCount').textContent = String(counts.active);
    byId('draftOnlyStyleCount').textContent = String(counts.draft);
    byId('archivedStyleCount').textContent = String(counts.archived);
    byId('releaseVersion').textContent = state.release && state.release.version ? state.release.version : '未发布';
    byId('releaseTime').textContent = state.release && state.release.publishedAt
      ? dateText(state.release.publishedAt)
      : '-';
    renderCategories();
    renderStyles();
    setCatalogTab(state.activeCatalogTab);
    fillCategoryForm();
    fillStyleForm();
    renderSelectedStylePreview();
  }

  function renderCategories() {
    const target = byId('categoryList');
    target.innerHTML = '';
    categories().forEach((category) => {
      const counts = styleStatusCounts(category.styles || []);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `list-item ${category.categoryId === state.currentCategoryId ? 'active' : ''}`;
      button.dataset.categoryId = category.categoryId;
      button.innerHTML = `
        <span class="list-title">${escapeHtml(categoryName(category))}</span>
        <span class="list-meta">${escapeHtml(category.categoryId)} / ${(category.styles || []).length} 张 / 上架 ${counts.active} / 未上架 ${counts.draft} / 下架 ${counts.archived}</span>
      `;
      button.addEventListener('click', () => {
        state.currentCategoryId = category.categoryId;
        const visibleStyles = filterStyles(category.styles || []);
        state.currentStyleId = (visibleStyles[0] && visibleStyles[0].styleId)
          || (category.styles && category.styles[0] && category.styles[0].styleId)
          || '';
        state.creatingStyleDraft = false;
        state.activeCatalogTab = 'category';
        renderCatalog();
      });
      target.appendChild(button);
    });
    if (!categories().length) target.innerHTML = '<div class="empty-state">暂无分类，先导入代码版或新增分类。</div>';
  }

  function renderStyles() {
    const target = byId('styleList');
    const category = selectedCategory();
    const styles = category ? filterStyles(category.styles || []) : [];
    $$('[data-style-status-filter]').forEach((button) => {
      button.classList.toggle('active', button.dataset.styleStatusFilter === state.styleStatusFilter);
    });
    target.innerHTML = '';
    if (state.creatingStyleDraft) {
      const draft = document.createElement('div');
      draft.className = 'style-item active style-item-draft';
      draft.innerHTML = `
        <span class="style-cover empty">NEW</span>
        <span>
          <span class="style-title">新建灵感卡<span class="style-status draft">未上架</span></span>
          <span class="style-meta">未保存 / 填写右侧表单后保存</span>
          <span class="style-desc">新增内容会先作为未上架草稿保存，发布后才进入小程序。</span>
        </span>
      `;
      target.appendChild(draft);
    }
    styles.forEach((style) => {
      const status = styleStatus(style);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `style-item ${style.styleId === state.currentStyleId ? 'active' : ''}`;
      const tags = (style.tags || []).slice(0, 4).map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join('');
      button.innerHTML = `
        ${renderPreview(style)}
          <span>
          <span class="style-title">${escapeHtml(styleName(style))}<span class="style-status ${status}">${styleStatusLabel(status)}</span></span>
          <span class="style-meta">${escapeHtml(style.styleId)} / priority ${Number(style.priority || 0)}</span>
          <span class="style-desc">${escapeHtml(truncate(style.promptSummary || style.description || '', 58))}</span>
          <span class="style-tags">${tags}</span>
        </span>
      `;
      button.addEventListener('click', () => {
        state.currentStyleId = style.styleId;
        state.creatingStyleDraft = false;
        state.activeCatalogTab = 'style';
        renderCatalog();
      });
      target.appendChild(button);
    });
    if (!styles.length && !state.creatingStyleDraft) target.innerHTML = '<div class="empty-state">当前分类在此状态下暂无灵感卡。</div>';
  }

  function renderPreview(style) {
    const src = previewImage(style);
    if (src) {
      return `<img class="style-cover" src="${escapeAttr(src)}" alt="">`;
    }
    return `<span class="style-cover empty">${escapeHtml((styleName(style) || 'SD').slice(0, 2).toUpperCase())}</span>`;
  }

  function previewImage(style) {
    if (!style) return '';
    return style.coverImageUrl
      || (style.sampleImageUrls && style.sampleImageUrls[0])
      || (!String(style.coverImage || '').startsWith('cloud://') ? style.coverImage : '')
      || ((style.sampleImages || []).find((item) => !String(item || '').startsWith('cloud://')) || '');
  }

  function setCatalogTab(tab) {
    state.activeCatalogTab = tab;
    byId('categoryTab').classList.toggle('active', tab === 'category');
    byId('styleTab').classList.toggle('active', tab === 'style');
    categoryForm.classList.toggle('hidden', tab !== 'category');
    styleForm.classList.toggle('hidden', tab !== 'style');
    renderSelectedStylePreview();
  }

  function fillCategoryForm() {
    const category = selectedCategory() || { categoryId: '', name: {}, icon: '', sortOrder: 100, status: 'active' };
    const f = categoryForm.elements;
    f.categoryId.value = category.categoryId || '';
    f.nameZh.value = (category.name && category.name.zh) || '';
    f.nameEn.value = (category.name && category.name.en) || '';
    f.icon.value = category.icon || '';
    f.sortOrder.value = category.sortOrder || 100;
    f.status.value = category.status || 'active';
  }

  function fillCategoryOptions() {
    const select = styleForm.elements.categoryId;
    select.innerHTML = '<option value="">AI 自动判断分类</option>' + categories().map((category) => (
      `<option value="${escapeAttr(category.categoryId)}">${escapeHtml(categoryName(category))}</option>`
    )).join('');
  }

  function categoryOptionsForAi() {
    return categories().map((category) => ({
      categoryId: category.categoryId,
      name: categoryName(category),
    }));
  }

  function fillStyleForm() {
    clearPendingDraftAsset();
    fillCategoryOptions();
    const category = selectedCategory();
    const style = selectedStyle() || {
      styleId: '',
      categoryId: '',
      name: {},
      priority: 0,
      tags: [],
      suitableFor: [],
      description: '',
      promptSummary: '',
      coverImage: '',
      sampleImages: [],
      previewTheme: {},
      allowText: false,
      preserveIdentity: true,
      modelPrefer: 'gpt-image-2',
      params: {},
      promptTemplate: {},
      version: '1.0.0',
      status: 'active',
    };
    const f = styleForm.elements;
    const theme = style.previewTheme || {};
    const params = style.params || (style.runtime && style.runtime.params) || {};
    const promptTemplate = style.promptTemplate || style.prompt || {};
    f.styleId.value = style.styleId || '';
    f.categoryId.value = style.categoryId || (state.creatingStyleDraft ? '' : ((category && category.categoryId) || ''));
    f.nameZh.value = (style.name && style.name.zh) || '';
    f.nameEn.value = (style.name && style.name.en) || '';
    f.priority.value = style.priority || 0;
    f.status.value = style.status || 'active';
    f.description.value = style.description || '';
    f.promptSummary.value = style.promptSummary || (style.display && style.display.promptSummary) || '';
    f.tags.value = lines(style.tags || (style.display && style.display.tags));
    f.suitableFor.value = lines(style.suitableFor || (style.display && style.display.suitableFor));
    f.coverImage.value = style.coverImage || (style.display && style.display.coverImage) || '';
    f.sampleImages.value = lines(style.sampleImages || (style.display && style.display.sampleImages));
    f.modelPrefer.value = style.modelPrefer || (style.runtime && style.runtime.modelPrefer) || 'gpt-image-2';
    f.size.value = params.size || '';
    f.quality.value = params.quality || '';
    f.version.value = style.version || (style.prompt && style.prompt.version) || '1.0.0';
    f.allowText.checked = style.allowText === true || (style.runtime && style.runtime.allowText === true);
    f.preserveIdentity.checked = style.preserveIdentity !== false && !(style.runtime && style.runtime.preserveIdentity === false);
    f.themeStart.value = theme.start || '';
    f.themeEnd.value = theme.end || '';
    f.themeAccent.value = theme.accent || '';
    f.themeInk.value = theme.ink || '';
    f.promptSystem.value = promptTemplate.system || '';
    f.promptUser.value = promptTemplate.user || '';
    f.negativeHints.value = lines(promptTemplate.negativeHints);
    renderSamplePreviewList();
  }

  function renderSelectedStylePreview() {
    const target = byId('selectedStylePreview');
    const style = selectedStyle();
    if (state.activeCatalogTab !== 'style' || !style) {
      target.classList.add('hidden');
      target.innerHTML = '';
      return;
    }
    const image = previewImage(style);
    const tags = (style.tags || []).slice(0, 6).map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join('');
    target.classList.remove('hidden');
    target.innerHTML = `
      <div class="selected-preview-media">
        ${image ? `<img src="${escapeAttr(image)}" alt="">` : `<span>${escapeHtml((styleName(style) || 'SD').slice(0, 2).toUpperCase())}</span>`}
      </div>
      <div class="selected-preview-info">
        <strong>${escapeHtml(styleName(style))}</strong>
        <p>${escapeHtml(style.promptSummary || style.description || '暂无效果描述')}</p>
        <div class="style-tags">${tags}</div>
      </div>
    `;
  }

  function renderSamplePreviewList() {
    const target = byId('samplePreviewList');
    if (!target) return;
    const fileIds = lineArray(styleForm.elements.sampleImages.value);
    if (!fileIds.length) {
      target.innerHTML = '<div class="empty-state slim">暂无效果图。上传后保存灵感卡即可发布到小程序。</div>';
      return;
    }
    target.innerHTML = fileIds.map((fileId) => {
      const url = state.assetUrlMap[fileId] || (!String(fileId).startsWith('cloud://') ? fileId : '');
      const media = url
        ? `<img src="${escapeAttr(url)}" alt="">`
        : `<span>${escapeHtml(fileId.slice(0, 2).toUpperCase())}</span>`;
      return `
        <div class="asset-preview-item">
          ${media}
          <button type="button" class="asset-remove-btn" data-remove-sample="${escapeAttr(fileId)}">移除</button>
        </div>
      `;
    }).join('');
  }

  function readCategoryForm() {
    const f = categoryForm.elements;
    return {
      categoryId: f.categoryId.value,
      name: { zh: f.nameZh.value, en: f.nameEn.value },
      icon: f.icon.value,
      sortOrder: Number(f.sortOrder.value || 100),
      status: f.status.value,
    };
  }

  function readStyleForm() {
    const f = styleForm.elements;
    const params = {};
    if (f.size.value.trim()) params.size = f.size.value.trim();
    if (f.quality.value.trim()) params.quality = f.quality.value.trim();
    return {
      styleId: f.styleId.value,
      categoryId: f.categoryId.value,
      name: { zh: f.nameZh.value, en: f.nameEn.value },
      priority: Number(f.priority.value || 0),
      status: f.status.value,
      description: f.description.value,
      promptSummary: f.promptSummary.value,
      tags: lineArray(f.tags.value),
      suitableFor: lineArray(f.suitableFor.value),
      coverImage: f.coverImage.value,
      sampleImages: lineArray(f.sampleImages.value),
      modelPrefer: f.modelPrefer.value || 'gpt-image-2',
      params,
      version: f.version.value || '1.0.0',
      allowText: f.allowText.checked,
      preserveIdentity: f.preserveIdentity.checked,
      previewTheme: {
        start: f.themeStart.value,
        end: f.themeEnd.value,
        accent: f.themeAccent.value,
        ink: f.themeInk.value,
      },
      promptTemplate: {
        system: f.promptSystem.value,
        user: f.promptUser.value,
        negativeHints: lineArray(f.negativeHints.value),
      },
    };
  }

  function addCategoryDraft() {
    state.creatingStyleDraft = false;
    state.currentCategoryId = '';
    state.activeCatalogTab = 'category';
    renderCatalog();
    categoryForm.reset();
    categoryForm.elements.sortOrder.value = 100;
    categoryForm.elements.status.value = 'active';
  }

  function addStyleDraft() {
    clearPendingDraftAsset();
    state.currentStyleId = '';
    state.creatingStyleDraft = true;
    state.styleStatusFilter = 'all';
    state.activeCatalogTab = 'style';
    renderCatalog();
    styleForm.reset();
    styleForm.elements.categoryId.value = '';
    styleForm.elements.priority.value = 0;
    styleForm.elements.status.value = 'draft';
    styleForm.elements.modelPrefer.value = 'gpt-image-2';
    styleForm.elements.version.value = '1.0.0';
    styleForm.elements.preserveIdentity.checked = true;
    byId('styleDraftAiImageInput').value = '';
    byId('styleDraftAiPrompt').value = '';
    byId('styleDraftAiResult').textContent = '上传图和提示词后，AI 会自动判断所属分类。';
  }

  async function uploadCover(file) {
    if (!file) return;
    if (file.size > 1024 * 1024) throw new Error('封面图片请控制在 1MB 内');
    const base64 = await fileToDataUrl(file);
    const data = await callAdmin('uploadAsset', {
      asset: {
        kind: 'cover',
        styleId: styleForm.elements.styleId.value || 'draft',
        filename: file.name,
        mimeType: file.type || 'image/jpeg',
        base64,
      },
    });
    styleForm.elements.coverImage.value = data.fileId || '';
    if (data.fileId && data.fileUrl) state.assetUrlMap[data.fileId] = data.fileUrl;
    renderSamplePreviewList();
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function uploadSampleImages(files) {
    const list = Array.from(files || []);
    if (!list.length) return;
    const existing = lineArray(styleForm.elements.sampleImages.value);
    for (const file of list.slice(0, 8)) {
      const prepared = await prepareImageForUpload(file);
      const data = await callAdmin('uploadAsset', {
        asset: {
          kind: 'sample',
          styleId: styleForm.elements.styleId.value || 'draft',
          filename: prepared.filename,
          mimeType: prepared.mimeType,
          base64: prepared.base64,
        },
      });
      if (data.fileId && !existing.includes(data.fileId)) existing.push(data.fileId);
      if (data.fileId && data.fileUrl) state.assetUrlMap[data.fileId] = data.fileUrl;
    }
    styleForm.elements.sampleImages.value = existing.join('\n');
    renderSamplePreviewList();
  }

  async function prepareImageForUpload(file, options = {}) {
    if (!file || !String(file.type || '').startsWith('image/')) {
      throw new Error('请选择图片文件');
    }
    const maxBytes = options.maxBytes || 920 * 1024;
    const maxSide = options.maxSide || 1440;
    const quality = options.quality || 0.82;
    if (file.size <= maxBytes && /image\/(jpeg|jpg|png|webp)/i.test(file.type || '')) {
      return {
        filename: file.name,
        mimeType: file.type || 'image/jpeg',
        base64: await fileToDataUrl(file),
      };
    }
    return {
      filename: `${file.name.replace(/\.[^.]+$/, '') || 'preview'}.jpg`,
      mimeType: 'image/jpeg',
      base64: await resizeImageToDataUrl(file, maxSide, quality, maxBytes),
    };
  }

  function resizeImageToDataUrl(file, maxSide, quality, maxBytes) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        let targetSide = maxSide;
        let dataUrl = '';
        for (let attempt = 0; attempt < 8; attempt += 1) {
          const scale = Math.min(1, targetSide / Math.max(img.width, img.height));
          const width = Math.max(1, Math.round(img.width * scale));
          const height = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          let nextQuality = Math.max(0.46, quality - attempt * 0.04);
          dataUrl = canvas.toDataURL('image/jpeg', nextQuality);
          while (dataUrl.length * 0.75 > maxBytes && nextQuality > 0.42) {
            nextQuality -= 0.08;
            dataUrl = canvas.toDataURL('image/jpeg', nextQuality);
          }
          if (dataUrl.length * 0.75 <= maxBytes) break;
          targetSide = Math.max(240, Math.floor(targetSide * 0.78));
        }
        URL.revokeObjectURL(objectUrl);
        if (dataUrl.length * 0.75 > maxBytes) {
          reject(new Error('图片压缩后仍然偏大，请换更小的图片或裁剪后再试'));
          return;
        }
        resolve(dataUrl);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('图片读取失败'));
      };
      img.src = objectUrl;
    });
  }

  async function uploadCoverAuto(file) {
    if (!file) return;
    const prepared = await prepareImageForUpload(file);
    const data = await callAdmin('uploadAsset', {
      asset: {
        kind: 'cover',
        styleId: styleForm.elements.styleId.value || 'draft',
        filename: prepared.filename,
        mimeType: prepared.mimeType,
        base64: prepared.base64,
      },
    });
    styleForm.elements.coverImage.value = data.fileId || '';
    if (data.fileId && data.fileUrl) state.assetUrlMap[data.fileId] = data.fileUrl;
    renderSamplePreviewList();
  }

  function clearPendingDraftAsset() {
    state.pendingDraftAsset = null;
  }

  async function uploadPendingDraftAssetIfNeeded() {
    const asset = state.pendingDraftAsset;
    if (!asset || !asset.base64) return null;
    const f = styleForm.elements;
    const existingSamples = lineArray(f.sampleImages.value);
    const alreadyHasCover = !!f.coverImage.value.trim();
    const alreadyHasSample = existingSamples.length > 0;
    if (alreadyHasCover && alreadyHasSample) {
      clearPendingDraftAsset();
      return null;
    }

    const data = await callAdmin('uploadAsset', {
      asset: {
        kind: 'sample',
        styleId: f.styleId.value || 'ai-draft',
        filename: asset.filename,
        mimeType: asset.mimeType,
        base64: asset.base64,
      },
    });
    if (data.fileId && data.fileUrl) state.assetUrlMap[data.fileId] = data.fileUrl;
    if (data.fileId && !alreadyHasCover) f.coverImage.value = data.fileId;
    if (data.fileId && !existingSamples.includes(data.fileId)) {
      f.sampleImages.value = [...existingSamples, data.fileId].join('\n');
    }
    clearPendingDraftAsset();
    renderSamplePreviewList();
    return data;
  }

  function applyStyleDraft(style, asset) {
    if (!style) return;
    const f = styleForm.elements;
    fillCategoryOptions();
    f.styleId.value = style.styleId || f.styleId.value || '';
    f.categoryId.value = style.categoryId || f.categoryId.value || state.currentCategoryId || '';
    f.nameZh.value = (style.name && style.name.zh) || '';
    f.nameEn.value = (style.name && style.name.en) || '';
    f.priority.value = Number(style.priority || 0);
    f.status.value = style.status || 'active';
    f.description.value = style.description || '';
    f.promptSummary.value = style.promptSummary || '';
    f.tags.value = lines(style.tags || []);
    f.suitableFor.value = lines(style.suitableFor || []);
    f.coverImage.value = style.coverImage || '';
    f.sampleImages.value = lines(style.sampleImages || []);
    f.modelPrefer.value = style.modelPrefer || f.modelPrefer.value || 'cx/gpt-5.5-image';
    f.size.value = (style.params && style.params.size) || 'auto';
    f.quality.value = (style.params && style.params.quality) || 'auto';
    f.version.value = style.version || '1.0.0';
    f.allowText.checked = style.allowText === true;
    f.preserveIdentity.checked = style.preserveIdentity !== false;
    const theme = style.previewTheme || {};
    f.themeStart.value = theme.start || '';
    f.themeEnd.value = theme.end || '';
    f.themeAccent.value = theme.accent || '';
    f.themeInk.value = theme.ink || '';
    const promptTemplate = style.promptTemplate || {};
    f.promptSystem.value = promptTemplate.system || '';
    f.promptUser.value = promptTemplate.user || '';
    f.negativeHints.value = lines(promptTemplate.negativeHints || []);
    if (asset && asset.fileId && asset.fileUrl) state.assetUrlMap[asset.fileId] = asset.fileUrl;
    renderSamplePreviewList();
  }

  async function generateStyleDraft() {
    const file = byId('styleDraftAiImageInput').files && byId('styleDraftAiImageInput').files[0];
    const prompt = byId('styleDraftAiPrompt').value.trim();
    if (!file && !prompt) throw new Error('请先上传预览图或填写提示词');
    const asset = file ? await prepareImageForUpload(file, {
      maxBytes: DRAFT_AI_IMAGE_MAX_BYTES,
      maxSide: 640,
      quality: 0.7,
    }) : null;
    state.pendingDraftAsset = asset;
    const data = await callAdmin('generateStyleDraft', {
      draft: {
        categoryId: selectedStyle() ? styleForm.elements.categoryId.value : '',
        categoryOptions: categoryOptionsForAi(),
        styleId: styleForm.elements.styleId.value,
        prompt,
        asset: asset ? {
          filename: asset.filename,
          mimeType: asset.mimeType,
          base64: asset.base64,
        } : null,
      },
    });
    applyStyleDraft(data.style, data.asset);
    byId('styleDraftAiResult').textContent = data.ai && data.ai.warning
      ? data.ai.warning
      : `已用 ${data.ai && data.ai.model ? data.ai.model : 'AI'} 生成草稿`;
  }

  async function loadOverview() {
    const [overview, paymentStatus] = await Promise.all([
      callAdmin('getOverview'),
      callAdmin('getPaymentScaffoldStatus'),
    ]);
    state.overview = overview;
    state.paymentStatus = paymentStatus;
    renderOverview();
  }

  function renderOverview() {
    const overview = state.overview || {};
    const analytics = overview.analytics || {};
    const summary = analytics.summary || {};
    renderKpis('overviewKpis', [
      ['用户', overview.users || summary.totalUsers || 0, '已注册/登录用户'],
      ['生成记录', overview.jobs || summary.totalJobs || 0, `成功率 ${summary.successRate || 0}%`],
      ['额度流水', overview.credits || 0, '消耗、退款、恢复、调整'],
      ['支付订单', overview.orders || 0, `${overview.paymentPlans || 0} 个套餐`],
    ]);
    const topStyles = analytics.topStyles || [];
    byId('overviewTopStyles').innerHTML = topStyles.length
      ? topStyles.slice(0, 8).map((row, index) => `
        <div class="rank-row">
          <span>${index + 1}</span>
          <strong>${escapeHtml(row.styleName || row.styleId)}</strong>
          <em>${Number(row.generateCount || 0)} 次</em>
        </div>
      `).join('')
      : '<div class="empty-state">暂无风格生成数据</div>';
    byId('overviewStatuses').innerHTML = Object.entries(overview.statuses || {}).map(([key, value]) => `
      <div class="status-chip"><span>${escapeHtml(key)}</span><strong>${Number(value || 0)}</strong></div>
    `).join('') || '<div class="empty-state">暂无任务状态</div>';
    const payment = state.paymentStatus || {};
    byId('overviewReserved').innerHTML = `
      <div class="note-card">
        <strong>支付</strong>
        <p>${escapeHtml(payment.message || '支付模型已预留，真实微信支付后续接入。')}</p>
      </div>
      <div class="note-card">
        <strong>AI 分析</strong>
        <p>接口已预留为 runStyleAiAnalysis，目前先落库 RESERVED 报告，不调用模型消耗。</p>
      </div>
    `;
  }

  async function loadUsers() {
    const keyword = byId('userKeywordInput').value.trim();
    const data = await callAdmin('listUsers', { keyword, pageSize: 30 });
    state.users = data.users || [];
    renderUsers(data.total || 0);
  }

  function renderUsers(total) {
    byId('usersTotal').textContent = `${total} total`;
    renderTable('usersTable', ['用户', '额度', '生成', '最近登录', '操作'], state.users, (user) => `
      <tr>
        <td><strong>${escapeHtml(user.userKey)}</strong><small>${escapeHtml(user.openIdMasked || '')}</small></td>
        <td>${Number(user.creditsBalance || 0)} / ${Number(user.creditsMax || 30)}</td>
        <td>${Number(user.successJobs || 0)} / ${Number(user.totalJobs || 0)}</td>
        <td>${dateText(user.lastLoginAt || user.updatedAt || user.createdAt)}</td>
        <td><button class="table-btn" type="button" data-user-detail="${escapeAttr(user.userKey)}">详情</button></td>
      </tr>
    `);
  }

  function protocolMeta(protocol) {
    return GENERATION_PROTOCOLS[protocol] || {
      label: protocol || '未配置',
      family: '未知',
      adapterStatus: 'planned',
      endpointPath: '',
      description: '这个协议还没有登记为可运行模板。',
    };
  }

  function adapterStatusLabel(value) {
    return value === 'supported' ? '已接入' : '待接入';
  }

  function renderGenerationProtocolHint() {
    const target = byId('generationProtocolHint');
    if (!target || !generationProfileForm) return;
    const meta = protocolMeta(generationProfileForm.elements.protocol.value);
    target.innerHTML = `
      <strong>${escapeHtml(meta.label)}</strong>
      <span> / ${escapeHtml(meta.family)} / ${adapterStatusLabel(meta.adapterStatus)}</span>
      <p>${escapeHtml(meta.description)}</p>
    `;
    if (!generationProfileForm.elements.endpointPath.value) {
      generationProfileForm.elements.endpointPath.placeholder = meta.endpointPath || '/images/generations';
    }
  }

  function renderGenerationProfiles() {
    const target = byId('generationProfilesTable');
    if (!state.generationProfiles || !state.generationProfiles.length) {
      target.innerHTML = '<div class="empty-state">暂无接口模板</div>';
      return;
    }
    target.innerHTML = state.generationProfiles.map((profile) => {
      const meta = protocolMeta(profile.protocol);
      const adapterStatus = profile.adapterStatus || meta.adapterStatus;
      const canActivate = adapterStatus === 'supported' && profile.status !== 'archived';
      return `
        <article class="profile-card ${profile.isActive ? 'active' : ''}">
          <div class="profile-card-head">
            <div>
              <strong>${escapeHtml(profile.name || profile.profileId)}</strong>
              <small>${escapeHtml(profile.profileId)}${profile.isActive ? ' / 当前' : ''}</small>
            </div>
            ${statusPill(profile.status || 'active')}
          </div>
          <dl class="profile-card-meta">
            <div><dt>接口协议</dt><dd>${escapeHtml(profile.protocolLabel || meta.label)}</dd></div>
            <div><dt>适配状态</dt><dd>${escapeHtml(adapterStatusLabel(adapterStatus))}</dd></div>
            <div><dt>接口路径</dt><dd>${escapeHtml(profile.endpointPath || '-')}</dd></div>
            <div><dt>结果解析</dt><dd>${escapeHtml(profile.responseParser || '-')}</dd></div>
          </dl>
          <div class="profile-card-actions">
            <button class="table-btn" type="button" data-profile-edit="${escapeAttr(profile.profileId)}">编辑</button>
            <button class="table-btn" type="button" data-profile-activate="${escapeAttr(profile.profileId)}" ${canActivate ? '' : 'disabled'}>设为当前</button>
            <button class="table-btn danger" type="button" data-profile-archive="${escapeAttr(profile.profileId)}">下架</button>
          </div>
        </article>
      `;
    }).join('');
  }

  async function loadUserDetail(userKey) {
    const data = await callAdmin('getUserDetail', { userKey });
    state.userDetail = data;
    renderUserDetail();
  }

  function renderUserDetail() {
    const data = state.userDetail || {};
    const user = data.user;
    if (!user) {
      byId('userDetail').innerHTML = '<div class="empty-state">没有找到用户</div>';
      return;
    }
    byId('creditAdjustForm').elements.userKey.value = user.userKey;
    const profile = user.profile || {};
    byId('userDetail').innerHTML = `
      <div class="detail-stack">
        <div><span>昵称</span><strong>${escapeHtml(profile.nickName || '未设置')}</strong></div>
        <div><span>userKey</span><strong>${escapeHtml(user.userKey)}</strong></div>
        <div><span>额度</span><strong>${Number(user.creditsBalance || 0)} / ${Number(user.creditsMax || 30)}</strong></div>
        <div><span>生成</span><strong>${Number(user.successJobs || 0)} 成功 / ${Number(user.totalJobs || 0)} 总数</strong></div>
        <div><span>最近登录</span><strong>${dateText(user.lastLoginAt || user.updatedAt || user.createdAt)}</strong></div>
      </div>
      <h3>最近生成</h3>
      ${miniList((data.jobs || []).slice(0, 5), (job) => `${job.status} / ${job.styleId || 'no-style'} / ${dateText(job.createdAt)}`)}
      <h3>最近流水</h3>
      ${miniList((data.creditLogs || []).slice(0, 5), (log) => `${log.type} / ${log.amount} / ${dateText(log.createdAt)}`)}
    `;
  }

  async function loadCreditLogs() {
    const userKey = byId('creditUserKeyInput').value.trim();
    const data = await callAdmin('listCreditLogs', { userKey, pageSize: 50 });
    state.creditLogs = data.logs || [];
    byId('creditsTotal').textContent = `${data.total || 0} total`;
    renderTable('creditsTable', ['时间', '用户', '类型', '额度', '余额', '原因'], state.creditLogs, (log) => `
      <tr>
        <td>${dateText(log.createdAt)}</td>
        <td>${escapeHtml(log.userKey || '')}</td>
        <td>${escapeHtml(log.type || '')}</td>
        <td>${Number(log.amount || 0)}</td>
        <td>${Number(log.balanceAfter || 0)}</td>
        <td>${escapeHtml(log.reason || log.jobId || '')}</td>
      </tr>
    `);
  }

  async function loadJobs() {
    const data = await callAdmin('listJobs', {
      userKey: byId('jobUserKeyInput').value.trim(),
      status: byId('jobStatusInput').value.trim(),
      styleId: byId('jobStyleIdInput').value.trim(),
      pageSize: 40,
    });
    state.jobs = data.jobs || [];
    byId('jobsTotal').textContent = `${data.total || 0} total`;
    renderTable('jobsTable', ['时间', '任务', '用户', '模式/风格', '模型/供应商', '状态', '额度'], state.jobs, (job) => `
      <tr>
        <td>${dateText(job.createdAt)}</td>
        <td><strong>${escapeHtml(job.jobId)}</strong><small>${escapeHtml(truncate(job.prompt || job.errorMessage || '', 52))}</small></td>
        <td>${escapeHtml(job.userKey || '')}</td>
        <td>${escapeHtml(job.createMode || '')} / ${escapeHtml(job.styleId || '-')}</td>
        <td>${escapeHtml(job.modelUsed || '-')}<small>${escapeHtml(job.modelProviderId || '')}</small></td>
        <td>${statusPill(job.status)}</td>
        <td>${Number(job.creditCost || 0)}${job.creditRefunded ? ' / 已退' : ''}</td>
      </tr>
    `);
  }

  async function loadPayments() {
    const [status, plans, orders] = await Promise.all([
      callAdmin('getPaymentScaffoldStatus'),
      callAdmin('listPaymentPlans'),
      callAdmin('listPaymentOrders', { pageSize: 40 }),
    ]);
    state.paymentStatus = status;
    state.plans = plans.plans || [];
    state.orders = orders.orders || [];
    renderPayments();
  }

  function renderPayments() {
    const status = state.paymentStatus || {};
    byId('paymentStatus').innerHTML = `
      <div class="detail-stack">
        <div><span>支付渠道</span><strong>${escapeHtml(status.provider || 'WECHAT_PAY')}</strong></div>
        <div><span>状态</span><strong>${escapeHtml(status.status || 'reserved')}</strong></div>
        <div><span>真实支付</span><strong>${status.canCreateRealPayment ? '可创建' : '暂未启用'}</strong></div>
        <div><span>启用套餐</span><strong>${Number(status.activePlanCount || 0)}</strong></div>
      </div>
      <p>${escapeHtml(status.message || '')}</p>
      ${miniList(status.requiredRuntime || [], (item) => item)}
    `;
    renderPlans();
    renderOrders();
  }

  function renderPlans() {
    renderTable('plansTable', ['套餐', '价格', '额度', '状态', '展示购买', '操作'], state.plans, (plan) => `
      <tr>
        <td><strong>${escapeHtml(plan.title || plan.planId)}</strong><small>${escapeHtml(plan.planId)}</small></td>
        <td>${moneyText(plan.priceFen)}</td>
        <td>${Number(plan.credits || 0)} + ${Number(plan.bonusCredits || 0)}</td>
        <td>${statusPill(plan.status || 'active')}</td>
        <td>${plan.allowPurchase ? '是' : '否'}</td>
        <td>
          <button class="table-btn" type="button" data-plan-edit="${escapeAttr(plan.planId)}">编辑</button>
          <button class="table-btn danger" type="button" data-plan-archive="${escapeAttr(plan.planId)}">下架</button>
        </td>
      </tr>
    `);
  }

  function renderOrders() {
    renderTable('ordersTable', ['订单', '用户', '套餐', '金额', '状态', '时间'], state.orders, (order) => `
      <tr>
        <td><strong>${escapeHtml(order.orderId || '')}</strong><small>${escapeHtml(order.title || '')}</small></td>
        <td>${escapeHtml(order.userKey || '')}</td>
        <td>${escapeHtml(order.planId || '')}</td>
        <td>${moneyText(order.priceFen)}</td>
        <td>${statusPill(order.status || 'DRAFT')}</td>
        <td>${dateText(order.createdAt)}</td>
      </tr>
    `);
  }

  function fillPlanForm(plan) {
    const f = planForm.elements;
    f.planId.value = plan.planId || '';
    f.title.value = plan.title || '';
    f.priceFen.value = Number(plan.priceFen || 0);
    f.credits.value = Number(plan.credits || 0);
    f.bonusCredits.value = Number(plan.bonusCredits || 0);
    f.sortOrder.value = Number(plan.sortOrder || 100);
    f.badge.value = plan.badge || '';
    f.status.value = plan.status || 'active';
    f.description.value = plan.description || '';
    f.allowPurchase.checked = !!plan.allowPurchase;
  }

  function readPlanForm() {
    const f = planForm.elements;
    return {
      planId: f.planId.value,
      title: f.title.value,
      priceFen: Number(f.priceFen.value || 0),
      credits: Number(f.credits.value || 0),
      bonusCredits: Number(f.bonusCredits.value || 0),
      sortOrder: Number(f.sortOrder.value || 100),
      badge: f.badge.value,
      status: f.status.value,
      description: f.description.value,
      allowPurchase: f.allowPurchase.checked,
    };
  }

  async function loadModelProviders() {
    const [data, profileData] = await Promise.all([
      callAdmin('listModelProviders'),
      callAdmin('listGenerationProfiles'),
    ]);
    state.modelProviders = data.providers || [];
    state.activeModelProvider = data.activeProvider || null;
    state.generationProfiles = profileData.profiles || [];
    state.activeGenerationProfile = profileData.activeProfile || null;
    renderModelProviders();
    if (!modelProviderForm.elements.providerId.value && state.activeModelProvider) {
      fillModelProviderForm(state.activeModelProvider);
    }
    if (generationProfileForm && !generationProfileForm.elements.profileId.value && state.activeGenerationProfile) {
      fillGenerationProfileForm(state.activeGenerationProfile);
    }
  }

  function renderModelProviders() {
    const active = state.activeModelProvider || {};
    const activeProfile = state.activeGenerationProfile || {};
    const activeProfileMeta = protocolMeta(activeProfile.protocol);
    const activeProfileStatus = activeProfile.profileId ? (activeProfile.adapterStatus || activeProfileMeta.adapterStatus) : '';
    byId('modelRuntimeBox').innerHTML = `
      <div class="runtime-cards">
        <div class="runtime-card"><span>当前供应商</span><strong>${escapeHtml(active.name || active.providerId || '未配置')}</strong></div>
        <div class="runtime-card"><span>供应商 ID</span><strong>${escapeHtml(active.providerId || '-')}</strong></div>
        <div class="runtime-card"><span>接口模板</span><strong>${escapeHtml(activeProfile.name || activeProfile.profileId || '-')}</strong></div>
        <div class="runtime-card"><span>默认图片模型</span><strong>${escapeHtml(active.defaultImageModel || '-')}</strong></div>
        <div class="runtime-card"><span>模板状态</span><strong>${escapeHtml(activeProfileStatus ? adapterStatusLabel(activeProfileStatus) : '-')}</strong></div>
      </div>
      <p class="runtime-note">运行时先读取“当前供应商”和“当前接口模板”：供应商提供地址、密钥和模型清单，接口模板负责请求体和响应解析。没有后台配置时才回退到云函数环境变量。</p>
    `;
    const providerTarget = byId('modelProvidersTable');
    if (!state.modelProviders.length) {
      providerTarget.innerHTML = '<div class="empty-state">暂无模型供应商</div>';
    } else {
      providerTarget.innerHTML = state.modelProviders.map((provider) => `
        <article class="provider-card ${provider.isActive ? 'active' : ''}">
          <div class="provider-card-main">
            <div>
              <strong>${escapeHtml(provider.name || provider.providerId)}</strong>
              <small>${escapeHtml(provider.providerId)}${provider.isActive ? ' / 当前' : ''}</small>
            </div>
            ${statusPill(provider.status || 'active')}
          </div>
          <dl class="provider-card-meta">
            <div><dt>接口根地址</dt><dd>${escapeHtml(provider.baseUrl || '-')}</dd></div>
            <div><dt>默认图片模型</dt><dd>${escapeHtml(provider.defaultImageModel || '-')}<small>${(provider.models || []).length} 个模型</small></dd></div>
            <div><dt>密钥状态</dt><dd>${provider.hasApiKey ? escapeHtml(provider.apiKeyMasked || '已保存') : '未填写'}</dd></div>
          </dl>
          <div class="provider-card-actions">
            <button class="table-btn" type="button" data-model-edit="${escapeAttr(provider.providerId)}">编辑</button>
            <button class="table-btn" type="button" data-model-test="${escapeAttr(provider.providerId)}">测试</button>
            <button class="table-btn" type="button" data-model-activate="${escapeAttr(provider.providerId)}">设为当前</button>
            <button class="table-btn danger" type="button" data-model-archive="${escapeAttr(provider.providerId)}">下架</button>
          </div>
        </article>
      `).join('');
    }
    renderGenerationProfiles();
  }

  function fillModelProviderForm(provider) {
    const f = modelProviderForm.elements;
    f.providerId.value = provider.providerId || '';
    f.name.value = provider.name || '';
    f.baseUrl.value = provider.baseUrl || '';
    f.apiKey.value = '';
    f.apiKey.placeholder = provider.hasApiKey ? `留空保留 ${provider.apiKeyMasked || '已保存 Key'}` : '请输入 API Key';
    f.defaultImageModel.value = provider.defaultImageModel || '';
    f.analysisModel.value = provider.analysisModel || '';
    f.models.value = lines(provider.models || []);
    f.allModels.value = lines(provider.allModels || []);
    f.sortOrder.value = Number(provider.sortOrder || 100);
    f.status.value = provider.status || 'active';
    f.notes.value = provider.notes || '';
    renderProviderModelOptions(provider.allModels || provider.models || []);
  }

  function readModelProviderForm() {
    const f = modelProviderForm.elements;
    return {
      providerId: f.providerId.value,
      name: f.name.value,
      baseUrl: f.baseUrl.value,
      apiKey: f.apiKey.value,
      defaultImageModel: f.defaultImageModel.value,
      analysisModel: f.analysisModel.value,
      models: lineArray(f.models.value),
      allModels: lineArray(f.allModels.value),
      sortOrder: Number(f.sortOrder.value || 100),
      status: f.status.value,
      notes: f.notes.value,
    };
  }

  function renderProviderModelOptions(models) {
    const target = byId('providerModelOptions');
    if (!target) return;
    target.innerHTML = lineArray(models).map((model) => `<option value="${escapeAttr(model)}"></option>`).join('');
  }

  function resetModelProviderForm() {
    modelProviderForm.reset();
    modelProviderForm.elements.sortOrder.value = 100;
    modelProviderForm.elements.status.value = 'active';
    modelProviderForm.elements.apiKey.placeholder = '请输入 API Key';
    byId('modelDiscoveryBox').textContent = '';
    renderProviderModelOptions([]);
  }

  async function saveModelProvider() {
    const provider = await callAdmin('saveModelProvider', { provider: readModelProviderForm() });
    fillModelProviderForm(provider);
    await loadModelProviders();
  }

  async function testModelProvider(providerId) {
    const payload = providerId
      ? { providerId }
      : { provider: readModelProviderForm() };
    const result = await callAdmin('testModelProvider', payload);
    showToast(`连接正常：${result.modelCount || 0} 个模型，接口 ${result.endpoint || '-'}`);
  }

  async function discoverModelProviderModels(providerId) {
    const payload = providerId
      ? { providerId }
      : { provider: readModelProviderForm() };
    const result = await callAdmin('discoverModelProviderModels', payload);
    const f = modelProviderForm.elements;
    if (result.imageModels && result.imageModels.length) {
      f.models.value = result.imageModels.join('\n');
      f.defaultImageModel.value = result.defaultImageModel || result.imageModels[0] || f.defaultImageModel.value;
    }
    if (result.allModels && result.allModels.length) {
      f.allModels.value = result.allModels.join('\n');
      f.analysisModel.value = result.analysisModel || result.allModels[0] || f.analysisModel.value;
      renderProviderModelOptions(result.allModels);
    }
    const saved = await callAdmin('saveModelProvider', { provider: readModelProviderForm() });
    byId('modelDiscoveryBox').textContent = `已拉取并保存：图片模型 ${result.imageModels.length} 个，全部模型 ${result.allModels.length} 个。`;
    fillModelProviderForm(saved);
    await loadModelProviders();
    showToast('模型列表已拉取并保存');
  }

  async function activateModelProvider(providerId) {
    const id = providerId || modelProviderForm.elements.providerId.value;
    if (!id) throw new Error('请先选择供应商');
    const provider = await callAdmin('activateModelProvider', { providerId: id });
    fillModelProviderForm(provider);
    await loadModelProviders();
  }

  function defaultGenerationProfileFormValues() {
    return {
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
      supportedModes: { image: true, text: true },
      sortOrder: 100,
      status: 'active',
      notes: '',
    };
  }

  function fillGenerationProfileForm(profile) {
    if (!generationProfileForm) return;
    const f = generationProfileForm.elements;
    const data = profile || defaultGenerationProfileFormValues();
    const params = data.defaultParams || {};
    const modes = data.supportedModes || {};
    f.profileId.value = data.profileId || '';
    f.name.value = data.name || '';
    f.protocol.value = data.protocol || 'openai-images-json';
    f.endpointPath.value = data.endpointPath || '/images/generations';
    f.imageInputMode.value = data.imageInputMode || 'dataUrlField';
    f.imageField.value = data.imageField || 'image';
    f.responseParser.value = data.responseParser || 'autoImage';
    f.status.value = data.status || 'active';
    f.size.value = params.size || 'auto';
    f.quality.value = params.quality || 'auto';
    f.background.value = params.background || 'auto';
    f.imageDetail.value = params.imageDetail || 'high';
    f.outputFormat.value = params.outputFormat || 'png';
    f.responseFormat.value = params.responseFormat || 'b64_json';
    f.sortOrder.value = Number(data.sortOrder || 100);
    f.supportImage.checked = modes.image !== false;
    f.supportText.checked = modes.text !== false;
    f.notes.value = data.notes || '';
    renderGenerationProtocolHint();
  }

  function readGenerationProfileForm() {
    const f = generationProfileForm.elements;
    return {
      profileId: f.profileId.value,
      name: f.name.value,
      protocol: f.protocol.value,
      endpointPath: f.endpointPath.value,
      imageInputMode: f.imageInputMode.value,
      imageField: f.imageField.value,
      responseParser: f.responseParser.value,
      defaultParams: {
        size: f.size.value,
        quality: f.quality.value,
        background: f.background.value,
        imageDetail: f.imageDetail.value,
        outputFormat: f.outputFormat.value,
        responseFormat: f.responseFormat.value,
      },
      supportedModes: {
        image: f.supportImage.checked,
        text: f.supportText.checked,
      },
      sortOrder: Number(f.sortOrder.value || 100),
      status: f.status.value,
      notes: f.notes.value,
    };
  }

  function resetGenerationProfileForm() {
    fillGenerationProfileForm(defaultGenerationProfileFormValues());
  }

  async function saveGenerationProfile() {
    const profile = await callAdmin('saveGenerationProfile', { profile: readGenerationProfileForm() });
    fillGenerationProfileForm(profile);
    await loadModelProviders();
  }

  async function activateGenerationProfile(profileId) {
    const id = profileId || generationProfileForm.elements.profileId.value;
    if (!id) throw new Error('请先选择接口模板');
    const profile = await callAdmin('activateGenerationProfile', { profileId: id });
    fillGenerationProfileForm(profile);
    await loadModelProviders();
  }

  async function loadAnalytics() {
    const periodDays = Number(byId('analyticsPeriodInput').value || 30);
    state.analytics = await callAdmin('getStyleAnalytics', { periodDays });
    renderAnalytics();
  }

  function renderAnalytics() {
    const analytics = state.analytics || {};
    const summary = analytics.summary || {};
    renderKpis('analyticsSummary', [
      ['总任务', summary.totalJobs || 0, `窗口 ${analytics.periodDays || 30} 天`],
      ['成功率', `${summary.successRate || 0}%`, `${summary.successJobs || 0} 成功`],
      ['失败/拦截', summary.failedJobs || 0, 'FAILED + BLOCKED'],
      ['支付订单', summary.paymentOrders || 0, `${summary.activePaymentPlans || 0} 个启用套餐`],
    ]);
    renderTable('analyticsStyles', ['风格', '生成次数', '平均耗时'], analytics.topStyles || [], (row) => `
      <tr>
        <td><strong>${escapeHtml(row.styleName || row.styleId)}</strong><small>${escapeHtml(row.styleId)}</small></td>
        <td>${Number(row.generateCount || 0)}</td>
        <td>${Number(row.avgDuration || 0)} ms</td>
      </tr>
    `);
    renderTable('analyticsModels', ['模型', '生成次数'], analytics.models || [], (row) => `
      <tr><td>${escapeHtml(row.model || 'unknown')}</td><td>${Number(row.generateCount || 0)}</td></tr>
    `);
    const contract = analytics.aiAnalysis || {};
    byId('analyticsContract').innerHTML = `
      <div class="detail-stack">
        <div><span>接口状态</span><strong>${escapeHtml(contract.status || 'reserved')}</strong></div>
        <div><span>后台 action</span><strong>${escapeHtml(contract.action || 'runStyleAiAnalysis')}</strong></div>
      </div>
      <h3>输入</h3>
      ${miniList(Object.entries(contract.inputContract || {}).map(([key, value]) => `${key}: ${value}`), (item) => item)}
      <h3>输出</h3>
      ${miniList(Object.entries(contract.outputContract || {}).map(([key, value]) => `${key}: ${value}`), (item) => item)}
    `;
  }

  async function loadAuditLogs() {
    const data = await callAdmin('listAuditLogs', { pageSize: 40 });
    state.auditLogs = data.logs || [];
    renderTable('auditTable', ['时间', '动作', '对象', '详情'], state.auditLogs, (log) => `
      <tr>
        <td>${dateText(log.createdAt)}</td>
        <td>${escapeHtml(log.action || '')}</td>
        <td>${escapeHtml(log.target || '')}</td>
        <td>${escapeHtml(truncate(JSON.stringify(log.detail || {}), 96))}</td>
      </tr>
    `);
  }

  function renderKpis(targetId, items) {
    byId(targetId).innerHTML = items.map(([label, value, note]) => `
      <div class="kpi-card">
        <span>${escapeHtml(label)}</span>
        <strong>${escapeHtml(value)}</strong>
        <em>${escapeHtml(note || '')}</em>
      </div>
    `).join('');
  }

  function renderTable(targetId, headers, rows, rowRenderer) {
    const target = byId(targetId);
    if (!rows || !rows.length) {
      target.innerHTML = '<div class="empty-state">暂无数据</div>';
      return;
    }
    target.innerHTML = `
      <table>
        <thead><tr>${headers.map((item) => `<th>${escapeHtml(item)}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(rowRenderer).join('')}</tbody>
      </table>
    `;
  }

  function miniList(items, renderer) {
    if (!items || !items.length) return '<div class="empty-state slim">暂无记录</div>';
    return `<ul class="mini-list">${items.map((item) => `<li>${escapeHtml(renderer(item))}</li>`).join('')}</ul>`;
  }

  function statusPill(value) {
    const raw = String(value || '-');
    const labels = {
      active: '启用',
      archived: '下架',
      success: '成功',
      failed: '失败',
      blocked: '拦截',
      paid: '已支付',
      refund: '退款',
      draft: '草稿',
      processing: '处理中',
      pending: '等待中',
    };
    const text = labels[raw.toLowerCase()] || raw;
    const tone = /success|paid|active/i.test(raw) ? 'good' : /fail|blocked|archived|refund/i.test(raw) ? 'bad' : 'neutral';
    return `<span class="pill ${tone}">${escapeHtml(text)}</span>`;
  }

  function moneyText(priceFen) {
    return `¥${(Number(priceFen || 0) / 100).toFixed(2)}`;
  }

  function dateText(value) {
    if (!value) return '-';
    if (typeof value === 'string') {
      const text = value.replace('T', ' ');
      return text.length > 19 ? text.slice(0, 19) : text;
    }
    if (typeof value === 'number') {
      return new Date(value).toLocaleString('zh-CN', { hour12: false });
    }
    if (value.$date) return dateText(value.$date);
    if (value.seconds) return dateText(value.seconds * 1000);
    return '-';
  }

  function truncate(value, max) {
    const text = String(value || '');
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/`/g, '&#96;');
  }

  function bindEvents() {
    byId('loginForm').addEventListener('submit', (event) => {
      event.preventDefault();
      handle(login);
    });
    byId('saveSettingsBtn').addEventListener('click', saveSettings);
    byId('logoutBtn').addEventListener('click', logout);
    byId('refreshBtn').addEventListener('click', loadActiveView);
    $$('.nav-item').forEach((button) => {
      button.addEventListener('click', () => setView(button.dataset.view));
    });

    byId('seedBtn').addEventListener('click', () => handle(async () => {
      const data = await callAdmin('seedFromCode');
      await refreshCatalog();
      showToast(`已导入 ${data.categoryCount} 个分类、${data.styleCount} 张灵感卡`);
    }));
    byId('publishBtn').addEventListener('click', () => handle(async () => {
      const data = await callAdmin('publishCatalog');
      await refreshCatalog();
      showToast(`已发布 ${data.styleCount} 张灵感卡到小程序`);
    }));
    byId('newCategoryBtn').addEventListener('click', addCategoryDraft);
    byId('newStyleBtn').addEventListener('click', addStyleDraft);
    byId('categoryTab').addEventListener('click', () => setCatalogTab('category'));
    byId('styleTab').addEventListener('click', () => setCatalogTab('style'));
    $$('[data-style-status-filter]').forEach((button) => {
      button.addEventListener('click', () => {
        state.styleStatusFilter = button.dataset.styleStatusFilter || 'all';
        state.currentStyleId = '';
        state.creatingStyleDraft = false;
        state.activeCatalogTab = 'style';
        renderCatalog();
      });
    });
    categoryForm.addEventListener('submit', (event) => {
      event.preventDefault();
      handle(async () => {
        const category = await callAdmin('saveCategory', { category: readCategoryForm() });
        state.currentCategoryId = category.categoryId;
        await refreshCatalog();
      }, '分类已保存');
    });
    byId('archiveCategoryBtn').addEventListener('click', () => handle(async () => {
      const categoryId = categoryForm.elements.categoryId.value;
      if (!categoryId) throw new Error('请先选择分类');
      await callAdmin('archiveCategory', { categoryId });
      state.currentCategoryId = '';
      await refreshCatalog();
    }, '分类已下架'));
    styleForm.addEventListener('submit', (event) => {
      event.preventDefault();
      handle(async () => {
        await uploadPendingDraftAssetIfNeeded();
        const style = await callAdmin('saveStyle', { style: readStyleForm() });
        state.currentCategoryId = style.categoryId;
        state.currentStyleId = style.styleId;
        state.creatingStyleDraft = false;
        await refreshCatalog();
      }, '灵感卡已保存');
    });
    byId('archiveStyleBtn').addEventListener('click', () => handle(async () => {
      const styleId = styleForm.elements.styleId.value;
      if (!styleId) throw new Error('请先选择灵感卡');
      await callAdmin('archiveStyle', { styleId });
      state.currentStyleId = '';
      state.creatingStyleDraft = false;
      await refreshCatalog();
    }, '灵感卡已下架'));
    byId('deleteStyleBtn').addEventListener('click', () => handle(async () => {
      const styleId = styleForm.elements.styleId.value;
      if (!styleId) throw new Error('请先选择灵感卡');
      if (!window.confirm(`确定删除灵感卡「${styleId}」？删除后需要重新发布，才会同步到小程序。`)) return;
      await callAdmin('deleteStyle', { styleId });
      state.currentStyleId = '';
      state.creatingStyleDraft = false;
      await refreshCatalog();
      showToast('灵感卡已删除');
    }));
    byId('coverUploadInput').addEventListener('change', (event) => {
      const file = event.target.files && event.target.files[0];
      handle(async () => uploadCoverAuto(file), '封面已上传');
      event.target.value = '';
    });

    byId('sampleUploadInput').addEventListener('change', (event) => {
      const files = event.target.files;
      handle(async () => uploadSampleImages(files), '效果图已上传');
      event.target.value = '';
    });
    styleForm.elements.sampleImages.addEventListener('input', renderSamplePreviewList);
    byId('samplePreviewList').addEventListener('click', (event) => {
      const button = event.target.closest('[data-remove-sample]');
      if (!button) return;
      const next = lineArray(styleForm.elements.sampleImages.value)
        .filter((fileId) => fileId !== button.dataset.removeSample);
      styleForm.elements.sampleImages.value = next.join('\n');
      renderSamplePreviewList();
    });
    byId('generateStyleDraftBtn').addEventListener('click', () => handle(async () => {
      await generateStyleDraft();
    }, 'AI 草稿已填入表单'));

    byId('searchUsersBtn').addEventListener('click', () => handle(loadUsers));
    byId('usersTable').addEventListener('click', (event) => {
      const button = event.target.closest('[data-user-detail]');
      if (button) handle(async () => loadUserDetail(button.dataset.userDetail));
    });
    byId('creditAdjustForm').addEventListener('submit', (event) => {
      event.preventDefault();
      const f = event.currentTarget.elements;
      handle(async () => {
        await callAdmin('adjustUserCredits', {
          userKey: f.userKey.value,
          amount: Number(f.amount.value || 0),
          reason: f.reason.value,
        });
        await loadUserDetail(f.userKey.value);
        f.amount.value = '';
        f.reason.value = '';
      }, '额度已调整并写入流水');
    });

    byId('loadCreditsBtn').addEventListener('click', () => handle(loadCreditLogs));
    byId('loadJobsBtn').addEventListener('click', () => handle(loadJobs));
    byId('loadPlansBtn').addEventListener('click', () => handle(loadPayments));
    planForm.addEventListener('submit', (event) => {
      event.preventDefault();
      handle(async () => {
        const plan = await callAdmin('savePaymentPlan', { plan: readPlanForm() });
        fillPlanForm(plan);
        await loadPayments();
      }, '套餐已保存');
    });
    byId('plansTable').addEventListener('click', (event) => {
      const editButton = event.target.closest('[data-plan-edit]');
      const archiveButton = event.target.closest('[data-plan-archive]');
      if (editButton) {
        const plan = state.plans.find((item) => item.planId === editButton.dataset.planEdit);
        if (plan) fillPlanForm(plan);
      }
      if (archiveButton) {
        handle(async () => {
          await callAdmin('archivePaymentPlan', { planId: archiveButton.dataset.planArchive });
          await loadPayments();
        }, '套餐已下架');
      }
    });
    byId('orderDraftForm').addEventListener('submit', (event) => {
      event.preventDefault();
      const f = event.currentTarget.elements;
      handle(async () => {
        await callAdmin('createPaymentOrderDraft', {
          userKey: f.userKey.value,
          planId: f.planId.value,
          remark: f.remark.value,
        });
        await loadPayments();
      }, '草稿订单已创建');
    });

    modelProviderForm.addEventListener('submit', (event) => {
      event.preventDefault();
      handle(saveModelProvider, '模型供应商已保存');
    });
    byId('newModelProviderBtn').addEventListener('click', resetModelProviderForm);
    byId('discoverModelProviderModelsBtn').addEventListener('click', () => handle(async () => {
      await discoverModelProviderModels('');
    }));
    byId('testModelProviderBtn').addEventListener('click', () => handle(async () => {
      await testModelProvider('');
    }));
    byId('activateModelProviderBtn').addEventListener('click', () => handle(async () => {
      await activateModelProvider('');
    }, '当前模型供应商已切换'));
    byId('modelProvidersTable').addEventListener('click', (event) => {
      const editButton = event.target.closest('[data-model-edit]');
      const testButton = event.target.closest('[data-model-test]');
      const activateButton = event.target.closest('[data-model-activate]');
      const archiveButton = event.target.closest('[data-model-archive]');
      if (editButton) {
        const provider = state.modelProviders.find((item) => item.providerId === editButton.dataset.modelEdit);
        if (provider) fillModelProviderForm(provider);
      }
      if (testButton) {
        handle(async () => testModelProvider(testButton.dataset.modelTest));
      }
      if (activateButton) {
        handle(async () => activateModelProvider(activateButton.dataset.modelActivate), '当前模型供应商已切换');
      }
      if (archiveButton) {
        handle(async () => {
          await callAdmin('archiveModelProvider', { providerId: archiveButton.dataset.modelArchive });
          await loadModelProviders();
        }, '模型供应商已下架');
      }
    });

    if (generationProfileForm) {
      generationProfileForm.addEventListener('submit', (event) => {
        event.preventDefault();
        handle(saveGenerationProfile, '接口模板已保存');
      });
      byId('newGenerationProfileBtn').addEventListener('click', resetGenerationProfileForm);
      generationProfileForm.elements.protocol.addEventListener('change', () => {
        const meta = protocolMeta(generationProfileForm.elements.protocol.value);
        generationProfileForm.elements.endpointPath.value = meta.endpointPath || generationProfileForm.elements.endpointPath.value;
        renderGenerationProtocolHint();
      });
      byId('activateGenerationProfileBtn').addEventListener('click', () => handle(async () => {
        await activateGenerationProfile('');
      }, '当前接口模板已切换'));
      byId('generationProfilesTable').addEventListener('click', (event) => {
        const editButton = event.target.closest('[data-profile-edit]');
        const activateButton = event.target.closest('[data-profile-activate]');
        const archiveButton = event.target.closest('[data-profile-archive]');
        if (editButton) {
          const profile = state.generationProfiles.find((item) => item.profileId === editButton.dataset.profileEdit);
          if (profile) fillGenerationProfileForm(profile);
        }
        if (activateButton) {
          handle(async () => activateGenerationProfile(activateButton.dataset.profileActivate), '当前接口模板已切换');
        }
        if (archiveButton) {
          handle(async () => {
            await callAdmin('archiveGenerationProfile', { profileId: archiveButton.dataset.profileArchive });
            await loadModelProviders();
          }, '接口模板已下架');
        }
      });
    }

    byId('loadAnalyticsBtn').addEventListener('click', () => handle(loadAnalytics));
    byId('runAiAnalysisBtn').addEventListener('click', () => handle(async () => {
      const periodDays = Number(byId('analyticsPeriodInput').value || 30);
      const report = await callAdmin('runStyleAiAnalysis', { periodDays });
      await loadAnalytics();
      showToast(`AI 分析占位报告已保存：${report.reportId}`);
    }));
    byId('loadAuditBtn').addEventListener('click', () => handle(loadAuditLogs));
  }

  loadSettings();
  bindEvents();
  showLogin();
})();
