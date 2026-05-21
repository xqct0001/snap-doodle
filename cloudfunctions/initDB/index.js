const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const JOBS_COLLECTION = 'jobs';
const USERS_COLLECTION = 'users';
const UPLOAD_TICKETS_COLLECTION = 'uploadTickets';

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

  for (const collectionName of [JOBS_COLLECTION, USERS_COLLECTION, UPLOAD_TICKETS_COLLECTION]) {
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
      collections: [JOBS_COLLECTION, USERS_COLLECTION, UPLOAD_TICKETS_COLLECTION],
      indexes: INDEXES.map((index) => `${index.collection || JOBS_COLLECTION}.${index.name}`),
      results,
    },
  };
};
