const cloud = require('wx-server-sdk');
const crypto = require('crypto');
const styleStore = require('./styleAdminStore');
const { buildUserKey } = require('./userIdentity');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
const $ = db.command.aggregate;

const USERS_COLLECTION = 'users';
const JOBS_COLLECTION = 'jobs';
const CREDIT_LOGS_COLLECTION = 'creditLogs';
const PAYMENT_PLANS_COLLECTION = 'paymentPlans';
const PAYMENT_ORDERS_COLLECTION = 'paymentOrders';
const PAYMENT_EVENTS_COLLECTION = 'paymentEvents';
const ADMIN_AUDIT_LOGS_COLLECTION = 'adminAuditLogs';
const STYLE_ANALYTICS_COLLECTION = 'styleAnalyticsReports';

function errorMessage(err) {
  return err && err.message ? err.message : String(err || 'unknown error');
}

function messageIncludes(err, parts) {
  const message = errorMessage(err).toLowerCase();
  return parts.some((part) => message.includes(part));
}

function isMissingCollectionError(err) {
  return messageIncludes(err, ['database collection not exists', 'collection not exists', 'collection not exist', 'collection does not exist']);
}

function isMissingDocError(err) {
  return messageIncludes(err, ['document not exists', 'document not exist', 'not found', 'does not exist']);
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

function pageSizeValue(value, fallback = 30, max = 100) {
  const num = Math.floor(numberValue(value, fallback));
  return Math.max(1, Math.min(max, num));
}

function pageValue(value) {
  const num = Math.floor(numberValue(value, 1));
  return Math.max(1, num);
}

function normalizeUserStatus(value) {
  const status = stringValue(value || 'active', 20).toLowerCase();
  if (!status || status === 'active') return 'active';
  if (status === 'frozen') return 'frozen';
  throw Object.assign(new Error('user status must be active or frozen'), { code: 1001 });
}

function normalizeUserRemark(value) {
  return stringValue(value, 240);
}

function buildUserListQuery(params = {}) {
  const page = pageValue(params.page);
  const pageSize = pageSizeValue(params.pageSize, 30, 100);
  const allowedSortFields = new Set(['lastLoginAt', 'updatedAt', 'createdAt', 'creditsBalance', 'totalJobs', 'successJobs']);
  const sortBy = allowedSortFields.has(String(params.sortBy || '')) ? String(params.sortBy) : 'lastLoginAt';
  const sortOrder = String(params.sortOrder || '').toLowerCase() === 'asc' ? 'asc' : 'desc';
  const status = params.status ? normalizeUserStatus(params.status) : '';
  return {
    keyword: stringValue(params.keyword, 120),
    status,
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    sortBy,
    sortOrder,
  };
}

function userAdminStatus(user) {
  return user && (user.status || (user.isFrozen ? 'frozen' : 'active')) === 'frozen' ? 'frozen' : 'active';
}

function matchesUserAdminStatus(user, status) {
  return !status || userAdminStatus(user) === status;
}

function userAdminWhere(status = '') {
  const where = { isDeleted: _.neq(true) };
  if (status === 'frozen') {
    where.isFrozen = true;
  } else if (status === 'active') {
    where.isFrozen = _.neq(true);
  }
  return where;
}

function maskValue(value, head = 8, tail = 4) {
  const text = String(value || '');
  if (text.length <= head + tail) return text;
  return `${text.slice(0, head)}...${text.slice(-tail)}`;
}

function toMillis(value) {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const time = new Date(value).getTime();
    return Number.isFinite(time) ? time : 0;
  }
  if (value.$date) {
    const time = new Date(value.$date).getTime();
    return Number.isFinite(time) ? time : 0;
  }
  if (typeof value.toDate === 'function') {
    const date = value.toDate();
    return date && Number.isFinite(date.getTime()) ? date.getTime() : 0;
  }
  return 0;
}

function publicUserForAdmin(user) {
  return {
    userKey: user.userKey || '',
    openIdMasked: maskValue(user.openId),
    unionIdMasked: maskValue(user.unionId),
    profile: user.profile || {},
    creditsBalance: Number(user.creditsBalance || 0),
    creditsGranted: Number(user.creditsGranted || 0),
    creditsUsed: Number(user.creditsUsed || 0),
    creditsMax: Number(user.creditsMax || 30),
    totalJobs: Number(user.totalJobs || 0),
    successJobs: Number(user.successJobs || 0),
    failJobs: Math.max(0, Number(user.totalJobs || 0) - Number(user.successJobs || 0)),
    nextCreditAt: user.nextCreditAt || '',
    createdAt: user.createdAt || '',
    updatedAt: user.updatedAt || '',
    lastLoginAt: user.lastLoginAt || '',
    status: user.status || (user.isFrozen ? 'frozen' : 'active'),
    remark: user.remark || '',
  };
}

function publicJobForAdmin(job) {
  return {
    jobId: job.jobId || '',
    userKey: job.userKey || buildUserKey(job.openId || ''),
    openIdMasked: maskValue(job.openId),
    status: job.status || '',
    styleId: job.styleId || '',
    styleName: job.styleName || '',
    createMode: job.createMode || (job.originalFileId ? 'image' : 'text'),
    prompt: job.prompt || '',
    modelUsed: job.modelUsed || job.modelId || '',
    modelProviderId: job.modelProviderId || '',
    aspectRatio: job.aspectRatio || '',
    imageControl: job.imageControl || '',
    quality: job.quality || '',
    background: job.background || '',
    imageDetail: job.imageDetail || '',
    creditCost: Number(job.creditCost || 0),
    creditCharged: !!job.creditCharged,
    creditRefunded: !!job.creditRefunded,
    resultStorage: job.resultStorage || '',
    localResultLost: !!job.localResultLost,
    errorMessage: job.errorMessage || job.error || '',
    createdAt: job.createdAt || '',
    updatedAt: job.updatedAt || '',
    finishedAt: job.finishedAt || '',
    duration: Number(job.duration || 0),
  };
}

function normalizePlan(input = {}) {
  const planId = stringValue(input.planId || input.id || input.title, 80)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!planId) throw Object.assign(new Error('Payment plan id is required'), { code: 1001 });
  const credits = Math.max(1, Math.floor(numberValue(input.credits, 0)));
  const priceFen = Math.max(0, Math.floor(numberValue(input.priceFen, 0)));
  if (!credits) throw Object.assign(new Error('Payment plan credits must be greater than 0'), { code: 1001 });
  return {
    planId,
    title: stringValue(input.title || planId, 120),
    description: stringValue(input.description, 500),
    badge: stringValue(input.badge, 80),
    credits,
    bonusCredits: Math.max(0, Math.floor(numberValue(input.bonusCredits, 0))),
    priceFen,
    currency: stringValue(input.currency || 'CNY', 12).toUpperCase(),
    status: input.status === 'archived' ? 'archived' : 'active',
    sortOrder: Math.floor(numberValue(input.sortOrder, 100)),
    allowPurchase: boolValue(input.allowPurchase, false),
    createdAt: input.createdAt || db.serverDate(),
    updatedAt: db.serverDate(),
  };
}

async function safeCount(collectionName, where = null) {
  try {
    let query = db.collection(collectionName);
    if (where) query = query.where(where);
    const res = await query.count();
    return Number(res && (res.total || res.count) || 0);
  } catch (err) {
    if (isMissingCollectionError(err)) return 0;
    throw err;
  }
}

async function safeList(collectionName, options = {}) {
  try {
    let query = db.collection(collectionName);
    if (options.where) query = query.where(options.where);
    if (options.orderBy) query = query.orderBy(options.orderBy, options.order || 'desc');
    if (options.skip) query = query.skip(options.skip);
    if (options.limit) query = query.limit(options.limit);
    const res = await query.get();
    return res && res.data ? res.data : [];
  } catch (err) {
    if (isMissingCollectionError(err)) return [];
    throw err;
  }
}

async function safeAggregate(collectionName, build) {
  try {
    let aggregate = db.collection(collectionName).aggregate();
    aggregate = build(aggregate);
    const res = await aggregate.end();
    return res && res.list ? res.list : [];
  } catch (err) {
    if (isMissingCollectionError(err)) return [];
    throw err;
  }
}

async function latestStyleAnalyticsReport() {
  const rows = await safeList(STYLE_ANALYTICS_COLLECTION, { orderBy: 'createdAt', order: 'desc', limit: 1 });
  return rows[0] || null;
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
    if (!isMissingCollectionError(err)) console.warn('[adminAudit] write failed:', errorMessage(err));
  }
}

async function listUsers(params = {}) {
  const query = buildUserListQuery(params);
  const baseWhere = userAdminWhere(query.status);
  let rows = [];
  let total = 0;
  if (query.keyword) {
    rows = await safeList(USERS_COLLECTION, { where: { ...baseWhere, userKey: query.keyword }, limit: query.pageSize });
    if (!rows.length) rows = await safeList(USERS_COLLECTION, { where: { ...baseWhere, openId: query.keyword }, limit: query.pageSize });
    if (!rows.length) rows = await safeList(USERS_COLLECTION, { where: { ...baseWhere, unionId: query.keyword }, limit: query.pageSize });
    rows = rows.filter((row) => !row.isDeleted).filter((row) => matchesUserAdminStatus(row, query.status));
    total = rows.length;
  } else {
    rows = await safeList(USERS_COLLECTION, {
      where: baseWhere,
      orderBy: query.sortBy,
      order: query.sortOrder,
      skip: query.skip,
      limit: query.pageSize,
    });
    total = await safeCount(USERS_COLLECTION, baseWhere);
  }
  const pageRows = rows
    .filter((row) => !row.isDeleted)
    .filter((row) => matchesUserAdminStatus(row, query.status));
  return {
    users: pageRows.map(publicUserForAdmin),
    page: query.page,
    pageSize: query.pageSize,
    total,
  };
}

async function getUserDetail(params = {}) {
  const userKey = stringValue(params.userKey, 120);
  if (!userKey) throw Object.assign(new Error('userKey is required'), { code: 1001 });
  const relatedPageSize = pageSizeValue(params.relatedPageSize, 20, 50);
  const userRows = await safeList(USERS_COLLECTION, { where: { userKey }, limit: 1 });
  const user = userRows[0] || null;
  const jobs = await safeList(JOBS_COLLECTION, { where: { userKey }, orderBy: 'createdAt', order: 'desc', limit: relatedPageSize });
  const creditLogs = await safeList(CREDIT_LOGS_COLLECTION, { where: { userKey }, orderBy: 'createdAt', order: 'desc', limit: relatedPageSize });
  const orders = await safeList(PAYMENT_ORDERS_COLLECTION, { where: { userKey }, orderBy: 'createdAt', order: 'desc', limit: relatedPageSize });
  return {
    user: user ? publicUserForAdmin(user) : null,
    jobs: jobs.map(publicJobForAdmin),
    creditLogs,
    orders,
  };
}

async function listUserJobs(params = {}) {
  const userKey = stringValue(params.userKey, 120);
  if (!userKey) throw Object.assign(new Error('userKey is required'), { code: 1001 });
  const page = pageValue(params.page);
  const pageSize = pageSizeValue(params.pageSize, 20, 50);
  const status = stringValue(params.status, 40);
  const where = { userKey };
  if (status) where.status = status;
  const jobs = await safeList(JOBS_COLLECTION, {
    where,
    orderBy: 'createdAt',
    order: 'desc',
    skip: (page - 1) * pageSize,
    limit: pageSize,
  });
  return {
    jobs: jobs.filter((job) => !job.isDeleted).map(publicJobForAdmin),
    page,
    pageSize,
    total: await safeCount(JOBS_COLLECTION, { ...where, isDeleted: _.neq(true) }),
  };
}

async function updateUserStatus(params = {}) {
  const userKey = stringValue(params.userKey, 120);
  const status = normalizeUserStatus(params.status);
  const remark = Object.prototype.hasOwnProperty.call(params, 'remark') ? normalizeUserRemark(params.remark) : null;
  if (!userKey) throw Object.assign(new Error('userKey is required'), { code: 1001 });
  const rows = await safeList(USERS_COLLECTION, { where: { userKey }, limit: 1 });
  const user = rows[0];
  if (!user) throw Object.assign(new Error('user not found'), { code: 1004 });
  const patch = {
    status,
    isFrozen: status === 'frozen',
    updatedAt: db.serverDate(),
  };
  if (remark !== null) patch.remark = remark;
  await db.collection(USERS_COLLECTION).doc(userKey).update({ data: patch });
  await createAuditLog('updateUserStatus', userKey, { status, remark });
  return getUserDetail({ userKey });
}

async function updateUserRemark(params = {}) {
  const userKey = stringValue(params.userKey, 120);
  const remark = normalizeUserRemark(params.remark);
  if (!userKey) throw Object.assign(new Error('userKey is required'), { code: 1001 });
  const rows = await safeList(USERS_COLLECTION, { where: { userKey }, limit: 1 });
  if (!rows[0]) throw Object.assign(new Error('user not found'), { code: 1004 });
  await db.collection(USERS_COLLECTION).doc(userKey).update({
    data: {
      remark,
      updatedAt: db.serverDate(),
    },
  });
  await createAuditLog('updateUserRemark', userKey, { remark });
  return getUserDetail({ userKey });
}

async function adjustUserCredits(params = {}) {
  const userKey = stringValue(params.userKey, 120);
  const amount = Math.trunc(numberValue(params.amount, 0));
  const reason = stringValue(params.reason || 'admin adjustment', 500);
  if (!userKey || !amount) throw Object.assign(new Error('userKey and non-zero amount are required'), { code: 1001 });
  if (Math.abs(amount) > 1000) throw Object.assign(new Error('credit adjustment is too large'), { code: 1001 });

  const rows = await safeList(USERS_COLLECTION, { where: { userKey }, limit: 1 });
  const user = rows[0];
  if (!user) throw Object.assign(new Error('user not found'), { code: 1004 });
  const current = Number(user.creditsBalance || 0);
  const effectiveAmount = amount < 0 ? -Math.min(Math.abs(amount), current) : amount;
  if (!effectiveAmount) throw Object.assign(new Error('credit adjustment has no effect'), { code: 1001 });
  const nextBalance = Math.max(0, current + effectiveAmount);
  const patch = {
    creditsBalance: _.inc(effectiveAmount),
    updatedAt: db.serverDate(),
  };
  if (effectiveAmount > 0) patch.creditsGranted = _.inc(effectiveAmount);
  if (effectiveAmount < 0) patch.creditsUsed = _.inc(Math.abs(effectiveAmount));
  await db.collection(CREDIT_LOGS_COLLECTION).add({
    data: {
      userKey,
      openId: user.openId || '',
      type: effectiveAmount > 0 ? 'ADMIN_GRANT' : 'ADMIN_DEDUCT',
      amount: effectiveAmount,
      balanceAfter: nextBalance,
      reason,
      requestId: stringValue(params.requestId || crypto.randomBytes(8).toString('hex'), 80),
      createdAt: db.serverDate(),
    },
  });
  if (effectiveAmount < 0) {
    const updateRes = await db.collection(USERS_COLLECTION).where({
      userKey,
      creditsBalance: _.gte(Math.abs(effectiveAmount)),
    }).update({ data: patch });
    if (!getUpdateCount(updateRes)) throw Object.assign(new Error('credit balance changed; retry adjustment'), { code: 1005 });
  } else {
    await db.collection(USERS_COLLECTION).doc(userKey).update({ data: patch });
  }
  await createAuditLog('adjustUserCredits', userKey, { amount: effectiveAmount, requestedAmount: amount, reason, balanceBefore: current, balanceAfter: nextBalance });
  return getUserDetail({ userKey });
}

async function listCreditLogs(params = {}) {
  const pageSize = pageSizeValue(params.pageSize, 50);
  const userKey = stringValue(params.userKey, 120);
  const type = stringValue(params.type, 40);
  const where = {};
  if (userKey) where.userKey = userKey;
  if (type) where.type = type;
  const filter = Object.keys(where).length ? where : null;
  const logs = await safeList(CREDIT_LOGS_COLLECTION, { where: filter, orderBy: 'createdAt', order: 'desc', limit: pageSize });
  return {
    logs,
    total: await safeCount(CREDIT_LOGS_COLLECTION, filter),
  };
}

async function listJobs(params = {}) {
  const pageSize = pageSizeValue(params.pageSize, 40);
  const where = {};
  const userKey = stringValue(params.userKey, 120);
  const status = stringValue(params.status, 40);
  const styleId = stringValue(params.styleId, 120);
  if (userKey) where.userKey = userKey;
  if (status) where.status = status;
  if (styleId) where.styleId = styleId;
  const jobs = await safeList(JOBS_COLLECTION, {
    where: Object.keys(where).length ? where : null,
    orderBy: 'createdAt',
    order: 'desc',
    limit: pageSize,
  });
  return {
    jobs: jobs.filter((job) => !job.isDeleted).map(publicJobForAdmin),
    total: await safeCount(JOBS_COLLECTION, Object.keys(where).length ? where : null),
  };
}

async function listPaymentPlans() {
  const plans = await safeList(PAYMENT_PLANS_COLLECTION, { orderBy: 'sortOrder', order: 'asc', limit: 100 });
  return {
    plans: plans.filter((plan) => !plan.isDeleted),
  };
}

async function savePaymentPlan(params = {}) {
  const plan = normalizePlan(params.plan || params);
  const existing = await safeList(PAYMENT_PLANS_COLLECTION, { where: { planId: plan.planId }, limit: 1 });
  if (existing[0] && existing[0]._id) {
    await db.collection(PAYMENT_PLANS_COLLECTION).doc(existing[0]._id).update({ data: plan });
  } else {
    await db.collection(PAYMENT_PLANS_COLLECTION).add({ data: plan });
  }
  await createAuditLog('savePaymentPlan', plan.planId, { priceFen: plan.priceFen, credits: plan.credits, status: plan.status });
  return plan;
}

async function archivePaymentPlan(params = {}) {
  const planId = stringValue(params.planId, 80);
  if (!planId) throw Object.assign(new Error('planId is required'), { code: 1001 });
  const rows = await safeList(PAYMENT_PLANS_COLLECTION, { where: { planId }, limit: 1 });
  if (!rows[0] || !rows[0]._id) return { planId, archived: false };
  await db.collection(PAYMENT_PLANS_COLLECTION).doc(rows[0]._id).update({
    data: { status: 'archived', updatedAt: db.serverDate() },
  });
  await createAuditLog('archivePaymentPlan', planId, {});
  return { planId, archived: true };
}

async function listPaymentOrders(params = {}) {
  const pageSize = pageSizeValue(params.pageSize, 40);
  const where = {};
  const userKey = stringValue(params.userKey, 120);
  const status = stringValue(params.status, 40);
  const planId = stringValue(params.planId, 80);
  if (userKey) where.userKey = userKey;
  if (status) where.status = status;
  if (planId) where.planId = planId;
  const orders = await safeList(PAYMENT_ORDERS_COLLECTION, {
    where: Object.keys(where).length ? where : null,
    orderBy: 'createdAt',
    order: 'desc',
    limit: pageSize,
  });
  return {
    orders,
    total: await safeCount(PAYMENT_ORDERS_COLLECTION, Object.keys(where).length ? where : null),
  };
}

async function createPaymentOrderDraft(params = {}) {
  const planId = stringValue(params.planId, 80);
  const userKey = stringValue(params.userKey, 120);
  if (!planId || !userKey) throw Object.assign(new Error('planId and userKey are required'), { code: 1001 });
  const plans = await safeList(PAYMENT_PLANS_COLLECTION, { where: { planId }, limit: 1 });
  const plan = plans[0];
  if (!plan || plan.status === 'archived') throw Object.assign(new Error('payment plan not found or archived'), { code: 1004 });
  const orderId = `po_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const order = {
    orderId,
    userKey,
    planId,
    title: plan.title || planId,
    credits: Number(plan.credits || 0) + Number(plan.bonusCredits || 0),
    priceFen: Number(plan.priceFen || 0),
    currency: plan.currency || 'CNY',
    status: 'DRAFT',
    channel: 'WECHAT_PAY',
    providerTradeNo: '',
    paidAt: '',
    refundedAt: '',
    remark: stringValue(params.remark, 500),
    createdAt: db.serverDate(),
    updatedAt: db.serverDate(),
  };
  await db.collection(PAYMENT_ORDERS_COLLECTION).add({ data: order });
  await createAuditLog('createPaymentOrderDraft', orderId, { userKey, planId });
  return order;
}

async function getPaymentScaffoldStatus() {
  const plans = await listPaymentPlans();
  return {
    provider: 'WECHAT_PAY',
    status: 'reserved',
    canCreateRealPayment: false,
    message: 'Payment data model is ready. Real WeChat Pay order creation is intentionally reserved until merchant config is added.',
    requiredRuntime: [
      'paymentPlans',
      'paymentOrders',
      'paymentEvents',
      'CloudBase cloudPay.unifiedOrder callback function',
    ],
    activePlanCount: plans.plans.filter((plan) => plan.status === 'active').length,
  };
}

async function statusSummary() {
  const rows = await safeAggregate(JOBS_COLLECTION, (aggregate) => aggregate
    .group({ _id: '$status', count: $.sum(1) }));
  return rows.reduce((acc, row) => {
    acc[row._id || 'UNKNOWN'] = Number(row.count || 0);
    return acc;
  }, {});
}

async function topStyleRows(limit = 20) {
  return safeAggregate(JOBS_COLLECTION, (aggregate) => aggregate
    .match({ status: 'SUCCESS' })
    .group({
      _id: '$styleId',
      generateCount: $.sum(1),
      avgDuration: $.avg('$duration'),
    })
    .sort({ generateCount: -1 })
    .limit(limit));
}

async function modelRows(limit = 20) {
  return safeAggregate(JOBS_COLLECTION, (aggregate) => aggregate
    .match({ status: 'SUCCESS' })
    .group({ _id: '$modelUsed', generateCount: $.sum(1) })
    .sort({ generateCount: -1 })
    .limit(limit));
}

async function creditRows() {
  return safeAggregate(CREDIT_LOGS_COLLECTION, (aggregate) => aggregate
    .group({
      _id: '$type',
      count: $.sum(1),
      amount: $.sum('$amount'),
    }));
}

async function styleNameMap() {
  const catalog = await styleStore.getPublishedDisplayCatalog();
  const map = {};
  ((catalog && catalog.categories) || []).forEach((category) => {
    (category.styles || []).forEach((style) => {
      const name = style.name || {};
      map[style.styleId] = name.zh || name.en || style.styleId;
    });
  });
  return map;
}

async function getStyleAnalytics(params = {}) {
  const periodDays = Math.max(1, Math.min(180, Math.floor(numberValue(params.periodDays, 30))));
  const [statuses, styleRows, models, credits, names] = await Promise.all([
    statusSummary(),
    topStyleRows(30),
    modelRows(20),
    creditRows(),
    styleNameMap(),
  ]);
  const totalJobs = Object.values(statuses).reduce((sum, count) => sum + Number(count || 0), 0);
  const successJobs = Number(statuses.SUCCESS || 0);
  const failedJobs = Number(statuses.FAILED || 0) + Number(statuses.BLOCKED || 0);
  const topStyles = styleRows
    .filter((row) => row._id)
    .map((row) => ({
      styleId: row._id,
      styleName: names[row._id] || row._id,
      generateCount: Number(row.generateCount || 0),
      avgDuration: Math.round(Number(row.avgDuration || 0)),
    }));
  const includeLatestReport = params.includeLatestReport !== false;
  return {
    periodDays,
    generatedAt: new Date().toISOString(),
    summary: {
      totalUsers: await safeCount(USERS_COLLECTION),
      totalJobs,
      successJobs,
      failedJobs,
      successRate: totalJobs ? Math.round((successJobs / totalJobs) * 1000) / 10 : 0,
      activePaymentPlans: (await listPaymentPlans()).plans.filter((plan) => plan.status === 'active').length,
      paymentOrders: await safeCount(PAYMENT_ORDERS_COLLECTION),
    },
    statuses,
    topStyles,
    models: models.map((row) => ({ model: row._id || 'unknown', generateCount: Number(row.generateCount || 0) })),
    creditLedger: credits.map((row) => ({ type: row._id || 'UNKNOWN', count: Number(row.count || 0), amount: Number(row.amount || 0) })),
    aiAnalysis: {
      status: 'reserved',
      action: 'runStyleAiAnalysis',
      inputContract: {
        topStyles: 'style popularity and duration rows',
        statuses: 'job status distribution',
        models: 'model usage distribution',
        creditLedger: 'credit balance movements',
      },
      outputContract: {
        insights: 'short business observations',
        recommendations: 'style catalog and payment package suggestions',
        anomalies: 'possible failure or refund spikes',
      },
    },
    latestReport: includeLatestReport ? await latestStyleAnalyticsReport() : null,
  };
}

async function runStyleAiAnalysis(params = {}) {
  const analytics = await getStyleAnalytics({ ...params, includeLatestReport: false });
  const reportId = `sar_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const report = {
    reportId,
    status: 'RESERVED',
    message: 'AI analysis endpoint is scaffolded. Connect the model call here when the analysis prompt is finalized.',
    analytics,
    createdAt: db.serverDate(),
  };
  try {
    await db.collection(STYLE_ANALYTICS_COLLECTION).add({ data: report });
  } catch (err) {
    if (!isMissingCollectionError(err)) throw err;
  }
  await createAuditLog('runStyleAiAnalysis', reportId, { status: report.status });
  return report;
}

async function listAuditLogs(params = {}) {
  const pageSize = pageSizeValue(params.pageSize, 40);
  const rows = await safeList(ADMIN_AUDIT_LOGS_COLLECTION, { orderBy: 'createdAt', order: 'desc', limit: pageSize });
  return { logs: rows };
}

async function getOverview() {
  const [users, jobs, credits, orders, plans, statuses, analytics] = await Promise.all([
    safeCount(USERS_COLLECTION),
    safeCount(JOBS_COLLECTION),
    safeCount(CREDIT_LOGS_COLLECTION),
    safeCount(PAYMENT_ORDERS_COLLECTION),
    listPaymentPlans(),
    statusSummary(),
    getStyleAnalytics({ periodDays: 30 }),
  ]);
  return {
    users,
    jobs,
    credits,
    orders,
    paymentPlans: plans.plans.length,
    statuses,
    analytics,
  };
}

module.exports = {
  adjustUserCredits,
  archivePaymentPlan,
  createPaymentOrderDraft,
  getOverview,
  getPaymentScaffoldStatus,
  getStyleAnalytics,
  getUserDetail,
  listUserJobs,
  listAuditLogs,
  listCreditLogs,
  listJobs,
  listPaymentOrders,
  listPaymentPlans,
  listUsers,
  normalizeUserRemark,
  normalizeUserStatus,
  buildUserListQuery,
  publicUserForAdmin,
  runStyleAiAnalysis,
  savePaymentPlan,
  updateUserRemark,
  updateUserStatus,
};
