const store = require('./styleAdminStore');
const systemStore = require('./adminSystemStore');
const modelProviderStore = require('./modelProviderStore');
const generationProfileStore = require('./generationProfileStore');
const styleDraftAiStore = require('./styleDraftAiStore');

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  if (!left.length || left.length !== right.length) return false;
  return require('crypto').timingSafeEqual(left, right);
}

function requireAdminToken(token) {
  const expected = process.env.SNAPDOODLE_ADMIN_TOKEN || process.env.ADMIN_TOKEN || '';
  if (!expected) {
    throw Object.assign(new Error('后台管理令牌未配置：请设置云函数环境变量 SNAPDOODLE_ADMIN_TOKEN'), { code: 1003 });
  }
  if (!safeEqual(token, expected)) {
    throw Object.assign(new Error('后台管理令牌不正确'), { code: 1003 });
  }
}

module.exports = async (params) => {
  requireAdminToken(params.token);
  const adminAction = String(params.adminAction || '').trim();

  switch (adminAction) {
    case 'getOverview':
      return systemStore.getOverview(params);
    case 'listUsers':
      return systemStore.listUsers(params);
    case 'getUserDetail':
      return systemStore.getUserDetail(params);
    case 'listUserJobs':
      return systemStore.listUserJobs(params);
    case 'updateUserStatus':
      return systemStore.updateUserStatus(params);
    case 'updateUserRemark':
      return systemStore.updateUserRemark(params);
    case 'adjustUserCredits':
      return systemStore.adjustUserCredits(params);
    case 'listCreditLogs':
      return systemStore.listCreditLogs(params);
    case 'listJobs':
      return systemStore.listJobs(params);
    case 'listPaymentPlans':
      return systemStore.listPaymentPlans(params);
    case 'savePaymentPlan':
      return systemStore.savePaymentPlan(params);
    case 'archivePaymentPlan':
      return systemStore.archivePaymentPlan(params);
    case 'listPaymentOrders':
      return systemStore.listPaymentOrders(params);
    case 'createPaymentOrderDraft':
      return systemStore.createPaymentOrderDraft(params);
    case 'getPaymentScaffoldStatus':
      return systemStore.getPaymentScaffoldStatus(params);
    case 'getStyleAnalytics':
      return systemStore.getStyleAnalytics(params);
    case 'runStyleAiAnalysis':
      return systemStore.runStyleAiAnalysis(params);
    case 'listAuditLogs':
      return systemStore.listAuditLogs(params);
    case 'listModelProviders':
      return modelProviderStore.listModelProviders(params);
    case 'saveModelProvider':
      return modelProviderStore.saveModelProvider(params);
    case 'activateModelProvider':
      return modelProviderStore.activateModelProvider(params);
    case 'archiveModelProvider':
      return modelProviderStore.archiveModelProvider(params);
    case 'testModelProvider':
      return modelProviderStore.testModelProvider(params);
    case 'discoverModelProviderModels':
      return modelProviderStore.discoverModelProviderModels(params);
    case 'listGenerationProfiles':
      return generationProfileStore.listGenerationProfiles(params);
    case 'saveGenerationProfile':
      return generationProfileStore.saveGenerationProfile(params);
    case 'activateGenerationProfile':
      return generationProfileStore.activateGenerationProfile(params);
    case 'archiveGenerationProfile':
      return generationProfileStore.archiveGenerationProfile(params);
    case 'listCatalog':
      return store.listAdminCatalog();
    case 'seedFromCode':
      return store.seedFromCode({ overwrite: params.overwrite === true });
    case 'saveCategory':
      return store.saveCategory(params.category || {});
    case 'archiveCategory':
      return store.archiveCategory(params.categoryId);
    case 'saveStyle':
      return store.saveStyle(params.style || {});
    case 'archiveStyle':
      return store.archiveStyle(params.styleId);
    case 'deleteStyle':
      return store.deleteStyle(params.styleId);
    case 'publishStyle':
      return store.publishStyle(params.styleId, params.openId || 'admin');
    case 'publishCatalog':
      return store.publishCatalog(params.openId || 'admin');
    case 'uploadAsset':
      return store.uploadAsset(params.asset || {});
    case 'generateStyleDraft':
      return styleDraftAiStore.generateStyleDraft(params.draft || {});
    default:
      throw Object.assign(new Error(`未知后台操作：${adminAction || '(empty)'}`), { code: 1001 });
  }
};
