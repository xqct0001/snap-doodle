const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const JOBS_COLLECTION = 'jobs';
const USERS_COLLECTION = 'users';
const UPLOAD_TICKETS_COLLECTION = 'uploadTickets';
const CREDIT_LOGS_COLLECTION = 'creditLogs';
const MEDIA_FILES_COLLECTION = 'mediaFiles';
const STYLE_USAGE_STATS_COLLECTION = 'styleUsageStats';
const STYLE_CATEGORIES_COLLECTION = 'styleCategories';
const STYLE_DRAFTS_COLLECTION = 'styleDrafts';
const STYLE_RELEASES_COLLECTION = 'styleReleases';
const PAYMENT_PLANS_COLLECTION = 'paymentPlans';
const PAYMENT_ORDERS_COLLECTION = 'paymentOrders';
const PAYMENT_EVENTS_COLLECTION = 'paymentEvents';
const ADMIN_AUDIT_LOGS_COLLECTION = 'adminAuditLogs';
const STYLE_ANALYTICS_COLLECTION = 'styleAnalyticsReports';
const MODEL_PROVIDERS_COLLECTION = 'modelProviders';
const GENERATION_PROFILES_COLLECTION = 'generationProfiles';

const INDEXES = [
  {
    collection: JOBS_COLLECTION,
    name: 'idx_openid_created',
    keys: { openId: 1, createdAt: -1 },
  },
  {
    collection: JOBS_COLLECTION,
    name: 'idx_openid_jobid',
    keys: { openId: 1, jobId: 1 },
  },
  {
    collection: JOBS_COLLECTION,
    name: 'idx_jobkey',
    keys: { jobKey: 1 },
  },
  {
    collection: JOBS_COLLECTION,
    name: 'idx_status_created',
    keys: { status: 1, createdAt: -1 },
  },
  {
    collection: JOBS_COLLECTION,
    name: 'idx_assets_expire',
    keys: { assetsExpired: 1, assetsExpireAt: 1 },
  },
  {
    collection: USERS_COLLECTION,
    name: 'idx_openid',
    keys: { openId: 1 },
  },
  {
    collection: USERS_COLLECTION,
    name: 'idx_unionid',
    keys: { unionId: 1 },
  },
  {
    collection: UPLOAD_TICKETS_COLLECTION,
    name: 'idx_openid_jobid',
    keys: { openId: 1, jobId: 1 },
  },
  {
    collection: UPLOAD_TICKETS_COLLECTION,
    name: 'idx_created',
    keys: { createdAt: -1 },
  },
  {
    collection: UPLOAD_TICKETS_COLLECTION,
    name: 'idx_expire',
    keys: { expireAt: 1 },
  },
  {
    collection: CREDIT_LOGS_COLLECTION,
    name: 'idx_user_created',
    keys: { userKey: 1, createdAt: -1 },
  },
  {
    collection: CREDIT_LOGS_COLLECTION,
    name: 'idx_openid_created',
    keys: { openId: 1, createdAt: -1 },
  },
  {
    collection: MEDIA_FILES_COLLECTION,
    name: 'idx_status_expire',
    keys: { status: 1, expireAt: 1 },
  },
  {
    collection: MEDIA_FILES_COLLECTION,
    name: 'idx_job_kind',
    keys: { jobId: 1, kind: 1 },
  },
  {
    collection: MEDIA_FILES_COLLECTION,
    name: 'idx_openid_created',
    keys: { openId: 1, createdAt: -1 },
  },
  {
    collection: MEDIA_FILES_COLLECTION,
    name: 'idx_fileid',
    keys: { fileId: 1 },
  },
  {
    collection: STYLE_USAGE_STATS_COLLECTION,
    name: 'idx_kind_count',
    keys: { kind: 1, generateCount: -1 },
  },
  {
    collection: STYLE_USAGE_STATS_COLLECTION,
    name: 'idx_styleid',
    keys: { styleId: 1 },
  },
  {
    collection: STYLE_CATEGORIES_COLLECTION,
    name: 'idx_status_sort',
    keys: { status: 1, sortOrder: 1 },
  },
  {
    collection: STYLE_DRAFTS_COLLECTION,
    name: 'idx_category_status_priority',
    keys: { categoryId: 1, status: 1, priority: -1 },
  },
  {
    collection: STYLE_DRAFTS_COLLECTION,
    name: 'idx_styleid',
    keys: { styleId: 1 },
  },
  {
    collection: STYLE_RELEASES_COLLECTION,
    name: 'idx_published',
    keys: { publishedAt: -1 },
  },
  {
    collection: PAYMENT_PLANS_COLLECTION,
    name: 'idx_status_sort',
    keys: { status: 1, sortOrder: 1 },
  },
  {
    collection: PAYMENT_PLANS_COLLECTION,
    name: 'idx_planid',
    keys: { planId: 1 },
  },
  {
    collection: PAYMENT_ORDERS_COLLECTION,
    name: 'idx_orderid',
    keys: { orderId: 1 },
  },
  {
    collection: PAYMENT_ORDERS_COLLECTION,
    name: 'idx_user_created',
    keys: { userKey: 1, createdAt: -1 },
  },
  {
    collection: PAYMENT_ORDERS_COLLECTION,
    name: 'idx_status_created',
    keys: { status: 1, createdAt: -1 },
  },
  {
    collection: PAYMENT_ORDERS_COLLECTION,
    name: 'idx_plan_created',
    keys: { planId: 1, createdAt: -1 },
  },
  {
    collection: PAYMENT_EVENTS_COLLECTION,
    name: 'idx_eventid',
    keys: { eventId: 1 },
  },
  {
    collection: PAYMENT_EVENTS_COLLECTION,
    name: 'idx_order_created',
    keys: { orderId: 1, createdAt: -1 },
  },
  {
    collection: ADMIN_AUDIT_LOGS_COLLECTION,
    name: 'idx_created',
    keys: { createdAt: -1 },
  },
  {
    collection: ADMIN_AUDIT_LOGS_COLLECTION,
    name: 'idx_action_created',
    keys: { action: 1, createdAt: -1 },
  },
  {
    collection: STYLE_ANALYTICS_COLLECTION,
    name: 'idx_created',
    keys: { createdAt: -1 },
  },
  {
    collection: STYLE_ANALYTICS_COLLECTION,
    name: 'idx_status_created',
    keys: { status: 1, createdAt: -1 },
  },
  {
    collection: MODEL_PROVIDERS_COLLECTION,
    name: 'idx_providerid',
    keys: { providerId: 1 },
  },
  {
    collection: MODEL_PROVIDERS_COLLECTION,
    name: 'idx_active_sort',
    keys: { status: 1, isActive: -1, sortOrder: 1 },
  },
  {
    collection: GENERATION_PROFILES_COLLECTION,
    name: 'idx_profileid',
    keys: { profileId: 1 },
  },
  {
    collection: GENERATION_PROFILES_COLLECTION,
    name: 'idx_active_sort',
    keys: { status: 1, isActive: -1, sortOrder: 1 },
  },
];

function errorMessage(err) {
  return err && err.message ? err.message : String(err || 'unknown error');
}

function errorCode(err) {
  return err && (err.errCode || err.code);
}

function messageIncludes(err, parts) {
  const message = errorMessage(err).toLowerCase();
  return parts.some((part) => message.includes(part));
}

function isAlreadyExistsError(err) {
  return messageIncludes(err, ['already exists', 'already exist', 'duplicate', 'resourceexist', 'table exist']);
}

function isMissingCollectionError(err) {
  return messageIncludes(err, ['collection not exists', 'collection not exist', 'collection does not exist']);
}

function placeholderData(collectionName, placeholderId) {
  const common = {
    createdAt: db.serverDate(),
    updatedAt: db.serverDate(),
  };
  if (collectionName === USERS_COLLECTION) {
    return {
      ...common,
      userKey: placeholderId,
      openId: '_system',
      appId: '_system',
      unionId: '',
      profile: {},
      creditsBalance: 5,
      creditsGranted: 5,
      creditsUsed: 0,
      creditsMax: 30,
      creditRegenIntervalMinutes: 30,
      lastCreditRegenAt: db.serverDate(),
      nextCreditAt: db.serverDate(),
      totalJobs: 0,
      successJobs: 0,
      isDeleted: true,
    };
  }
  if (collectionName === CREDIT_LOGS_COLLECTION) {
    return {
      ...common,
      userKey: '_system',
      openId: '_system',
      type: '_system',
      amount: 0,
      balanceAfter: 0,
      jobId: '',
      reason: '_system',
      isDeleted: true,
    };
  }
  if (collectionName === UPLOAD_TICKETS_COLLECTION) {
    return {
      ...common,
      uploadTicket: placeholderId,
      openId: '_system',
      userKey: '_system',
      jobId: placeholderId,
      cloudPath: '_system',
      status: '_system',
      expireAt: db.serverDate(),
      isDeleted: true,
    };
  }
  if (collectionName === MEDIA_FILES_COLLECTION) {
    return {
      ...common,
      mediaId: placeholderId,
      fileId: '_system',
      cloudPath: '_system',
      jobId: placeholderId,
      openId: '_system',
      userKey: '_system',
      kind: '_system',
      mimeType: '',
      size: 0,
      status: '_system',
      expireAt: db.serverDate(),
      deleteAttempts: 0,
      lastError: '',
      isDeleted: true,
    };
  }
  if (collectionName === STYLE_USAGE_STATS_COLLECTION) {
    return {
      ...common,
      openId: '_system',
      kind: 'style',
      styleId: placeholderId,
      generateCount: 0,
      isDeleted: true,
    };
  }
  if (collectionName === STYLE_CATEGORIES_COLLECTION) {
    return {
      ...common,
      categoryId: placeholderId,
      name: { zh: '_system', en: '_system' },
      icon: 'SY',
      sortOrder: 9999,
      status: 'archived',
      isDeleted: true,
    };
  }
  if (collectionName === STYLE_DRAFTS_COLLECTION) {
    return {
      ...common,
      styleId: placeholderId,
      name: { zh: '_system', en: '_system' },
      categoryId: '_system',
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
      promptTemplate: { system: '', user: '_system', negativeHints: [] },
      version: '1.0.0',
      status: 'archived',
      isDeleted: true,
    };
  }
  if (collectionName === STYLE_RELEASES_COLLECTION) {
    return {
      ...common,
      releaseId: placeholderId,
      version: '_system',
      source: '_system',
      publishedAt: '',
      publishedBy: '_system',
      categoryCount: 0,
      styleCount: 0,
      catalog: { categories: [] },
      isDeleted: true,
    };
  }
  if (collectionName === PAYMENT_PLANS_COLLECTION) {
    return {
      ...common,
      planId: placeholderId,
      title: '_system',
      description: '_system',
      badge: '',
      credits: 1,
      bonusCredits: 0,
      priceFen: 0,
      currency: 'CNY',
      status: 'archived',
      sortOrder: 9999,
      allowPurchase: false,
      isDeleted: true,
    };
  }
  if (collectionName === PAYMENT_ORDERS_COLLECTION) {
    return {
      ...common,
      orderId: placeholderId,
      userKey: '_system',
      openId: '_system',
      planId: '_system',
      title: '_system',
      credits: 0,
      priceFen: 0,
      currency: 'CNY',
      status: '_system',
      channel: 'WECHAT_PAY',
      providerTradeNo: '',
      paidAt: '',
      refundedAt: '',
      isDeleted: true,
    };
  }
  if (collectionName === PAYMENT_EVENTS_COLLECTION) {
    return {
      ...common,
      eventId: placeholderId,
      orderId: '_system',
      provider: 'WECHAT_PAY',
      eventType: '_system',
      rawPayloadHash: '',
      rawPayload: {},
      verified: false,
      processedAt: '',
      processError: '',
      isDeleted: true,
    };
  }
  if (collectionName === ADMIN_AUDIT_LOGS_COLLECTION) {
    return {
      ...common,
      action: '_system',
      target: placeholderId,
      detail: {},
      isDeleted: true,
    };
  }
  if (collectionName === STYLE_ANALYTICS_COLLECTION) {
    return {
      ...common,
      reportId: placeholderId,
      status: 'RESERVED',
      message: '_system',
      analytics: {},
      isDeleted: true,
    };
  }
  if (collectionName === MODEL_PROVIDERS_COLLECTION) {
    return {
      ...common,
      providerId: placeholderId,
      name: '_system',
      baseUrl: 'https://example.com/v1',
      apiKey: '',
      defaultImageModel: 'cx/gpt-5.5-image',
      analysisModel: 'cx/gpt-5.5',
      models: ['cx/gpt-5.5-image'],
      allModels: ['cx/gpt-5.5'],
      status: 'archived',
      isActive: false,
      sortOrder: 9999,
      notes: '_system',
      source: 'system',
      isDeleted: true,
    };
  }
  if (collectionName === GENERATION_PROFILES_COLLECTION) {
    return {
      ...common,
      profileId: placeholderId,
      name: '_system',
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
      status: 'archived',
      isActive: false,
      sortOrder: 9999,
      notes: '_system',
      source: 'system',
      isDeleted: true,
    };
  }
  return {
    ...common,
    jobId: placeholderId,
    openId: '_system',
    styleId: '_system',
    originalFileId: '_system',
    status: '_system',
    modelUsed: '_system',
    retryCount: 0,
    isDeleted: true,
    creditCost: 0,
    creditCharged: false,
    creditRefunded: false,
    resultStorage: 'LOCAL_ONLY',
    assetsExpireAt: '',
    sourceExpireAt: '',
    resultExpireAt: '',
    assetsExpired: false,
    finishedAt: null,
    duration: 0,
  };
}

async function verifyCollection(collectionName) {
  await db.collection(collectionName).limit(1).get();
}

async function ensureCollection(collectionName) {
  if (typeof db.createCollection === 'function') {
    try {
      await db.createCollection(collectionName);
      return { collection: collectionName, status: 'created' };
    } catch (err) {
      if (isAlreadyExistsError(err)) {
        await verifyCollection(collectionName);
        return { collection: collectionName, status: 'exists' };
      }
      throw err;
    }
  }

  const placeholderId = `_init_placeholder_${collectionName}_${Date.now()}`;
  let docId = '';
  let added = false;
  try {
    const addRes = await db.collection(collectionName).add({
      data: placeholderData(collectionName, placeholderId),
    });
    docId = addRes && addRes._id;
    added = true;
    return { collection: collectionName, status: 'created_or_verified' };
  } finally {
    if (added) {
      if (docId) {
        await db.collection(collectionName).doc(docId).remove();
      } else {
        const tmp = await db.collection(collectionName).where({ openId: '_system' }).get();
        if (tmp.data && tmp.data.length) {
          await db.collection(collectionName).doc(tmp.data[0]._id).remove();
        }
      }
    }
  }
}

async function ensureIndex(index) {
  const collectionName = index.collection || JOBS_COLLECTION;
  const collection = db.collection(collectionName);
  if (typeof collection.createIndex !== 'function') {
    return {
      index: index.name,
      collection: collectionName,
      keys: index.keys,
      status: 'skipped',
      message: 'createIndex is not available in current wx-server-sdk; create this index in CloudBase console if needed',
    };
  }

  try {
    await collection.createIndex({
      keys: index.keys,
      name: index.name,
    });
    return { index: index.name, collection: collectionName, keys: index.keys, status: 'created' };
  } catch (err) {
    if (isMissingCollectionError(err)) {
      throw Object.assign(new Error(`${collectionName} collection missing while creating index ${index.name}`), { code: 3002 });
    }
    if (isAlreadyExistsError(err) || errorCode(err) === -1) {
      return { index: index.name, collection: collectionName, keys: index.keys, status: 'exists' };
    }
    return {
      index: index.name,
      collection: collectionName,
      keys: index.keys,
      status: 'error',
      errCode: errorCode(err),
      message: errorMessage(err),
    };
  }
}

exports.main = async () => {
  const results = [];

  const collections = [
    JOBS_COLLECTION,
    USERS_COLLECTION,
    UPLOAD_TICKETS_COLLECTION,
    CREDIT_LOGS_COLLECTION,
    MEDIA_FILES_COLLECTION,
    STYLE_USAGE_STATS_COLLECTION,
    STYLE_CATEGORIES_COLLECTION,
    STYLE_DRAFTS_COLLECTION,
    STYLE_RELEASES_COLLECTION,
    PAYMENT_PLANS_COLLECTION,
    PAYMENT_ORDERS_COLLECTION,
    PAYMENT_EVENTS_COLLECTION,
    ADMIN_AUDIT_LOGS_COLLECTION,
    STYLE_ANALYTICS_COLLECTION,
    MODEL_PROVIDERS_COLLECTION,
    GENERATION_PROFILES_COLLECTION,
  ];

  for (const collectionName of collections) {
    try {
      results.push(await ensureCollection(collectionName));
    } catch (err) {
      results.push({
        collection: collectionName,
        status: 'error',
        errCode: errorCode(err),
        message: errorMessage(err),
      });
    }
  }

  for (const index of INDEXES) {
    results.push(await ensureIndex(index));
  }

  const failed = results.filter((item) => item.status === 'error');
  const skipped = results.filter((item) => item.status === 'skipped');
  return {
    code: failed.length ? 3003 : 0,
    message: failed.length
      ? 'collections ensured, some operations failed'
      : skipped.length
        ? 'collections are ready; index creation skipped by runtime'
        : 'collections and indexes are ready',
    data: {
      collections,
      indexes: INDEXES.map((index) => `${index.collection || JOBS_COLLECTION}.${index.name}`),
      results,
    },
  };
};
