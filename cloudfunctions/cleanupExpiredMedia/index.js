const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

const BATCH_LIMIT = 100;

function errorMessage(err) {
  return err && err.message ? err.message : String(err || 'unknown error');
}

function isMissingCollectionError(err) {
  const message = errorMessage(err).toLowerCase();
  return message.includes('database collection not exists')
    || message.includes('collection not exists')
    || message.includes('collection not exist')
    || message.includes('collection does not exist');
}

async function markDeleteFailed(items, err) {
  await Promise.all(items.map((item) => db.collection('mediaFiles').doc(item._id).update({
    data: {
      deleteAttempts: _.inc(1),
      lastError: errorMessage(err).slice(0, 500),
      updatedAt: db.serverDate(),
    },
  }).catch(() => {})));
}

async function markMediaDeleted(items, reason) {
  await Promise.all(items.map((item) => db.collection('mediaFiles').doc(item._id).update({
    data: {
      status: 'DELETED',
      deletedAt: db.serverDate(),
      deleteReason: reason,
      updatedAt: db.serverDate(),
    },
  }).catch(() => {})));
}

async function markJobsExpired(items) {
  const byJob = new Map();
  items.forEach((item) => {
    if (!item.jobId || !item.openId) return;
    const key = `${item.openId}:${item.jobId}`;
    if (!byJob.has(key)) {
      byJob.set(key, {
        jobId: item.jobId,
        openId: item.openId,
        resultExpired: false,
        sourceExpired: false,
      });
    }
    const entry = byJob.get(key);
    if (item.kind === 'result') entry.resultExpired = true;
    if (item.kind === 'source') entry.sourceExpired = true;
  });

  await Promise.all([...byJob.values()].map((entry) => {
    const patch = {
      updatedAt: db.serverDate(),
    };
    if (entry.resultExpired) {
      patch.assetsExpired = true;
      patch.resultDeletedAt = db.serverDate();
    }
    if (entry.sourceExpired) {
      patch.sourceExpired = true;
      patch.sourceDeletedAt = db.serverDate();
    }
    return db.collection('jobs').where({
      openId: entry.openId,
      jobId: entry.jobId,
    }).update({ data: patch }).catch(() => {});
  }));
}

exports.main = async () => {
  const now = new Date();
  let items = [];

  try {
    const res = await db.collection('mediaFiles')
      .where({
        status: 'ACTIVE',
        expireAt: _.lte(now),
      })
      .limit(BATCH_LIMIT)
      .get();
    items = res.data || [];
  } catch (err) {
    if (isMissingCollectionError(err)) {
      return {
        code: 0,
        message: 'mediaFiles collection is not ready',
        data: { scanned: 0, deleted: 0, skipped: true },
      };
    }
    throw err;
  }

  const fileIds = [...new Set(items.map((item) => item.fileId).filter(Boolean))];
  if (!fileIds.length) {
    return {
      code: 0,
      message: 'no expired media',
      data: { scanned: items.length, deleted: 0, hasMore: false },
    };
  }

  try {
    await cloud.deleteFile({ fileList: fileIds });
    await markMediaDeleted(items, 'expired after 48h');
    await markJobsExpired(items);
  } catch (err) {
    await markDeleteFailed(items, err);
    return {
      code: 3001,
      message: 'delete expired media failed',
      data: {
        scanned: items.length,
        deleted: 0,
        error: errorMessage(err),
      },
    };
  }

  return {
    code: 0,
    message: 'expired media deleted',
    data: {
      scanned: items.length,
      deleted: fileIds.length,
      hasMore: items.length === BATCH_LIMIT,
    },
  };
};
