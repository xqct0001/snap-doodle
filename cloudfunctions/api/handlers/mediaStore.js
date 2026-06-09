const cloud = require('wx-server-sdk');
const crypto = require('crypto');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

const MEDIA_COLLECTION = 'mediaFiles';
const MEDIA_TTL_MS = 48 * 60 * 60 * 1000;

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

function buildMediaId(jobId, kind, fileId) {
  return crypto.createHash('sha1').update(`${jobId}:${kind}:${fileId}`).digest('hex');
}

function createExpireAt(ttlMs = MEDIA_TTL_MS) {
  return new Date(Date.now() + ttlMs);
}

async function registerMediaFile(options) {
  const fileId = String(options.fileId || '').trim();
  const jobId = String(options.jobId || '').trim();
  const kind = String(options.kind || '').trim();

  if (!fileId || !jobId || !kind) return null;

  const expireAt = options.expireAt || createExpireAt(options.ttlMs);
  const mediaId = buildMediaId(jobId, kind, fileId);
  const data = {
    mediaId,
    fileId,
    cloudPath: options.cloudPath || '',
    jobId,
    openId: options.openId || '',
    userKey: options.userKey || '',
    kind,
    mimeType: options.mimeType || '',
    size: Number(options.size || 0),
    status: 'ACTIVE',
    expireAt,
    deleteAttempts: 0,
    lastError: '',
    source: options.source || 'snapdoodle',
    createdAt: db.serverDate(),
    updatedAt: db.serverDate(),
  };

  try {
    await db.collection(MEDIA_COLLECTION).doc(mediaId).set({ data });
    return { mediaId, expireAt };
  } catch (err) {
    if (isMissingCollectionError(err)) {
      throw Object.assign(new Error('mediaFiles collection missing; run initDB'), { code: 3002 });
    }
    throw err;
  }
}

async function deleteJobMedia(jobId, openId, reason = 'job deleted') {
  try {
    const res = await db.collection(MEDIA_COLLECTION)
      .where({
        jobId,
        openId,
        status: _.neq('DELETED'),
      })
      .limit(100)
      .get();
    const items = res.data || [];
    const fileIds = [...new Set(items.map((item) => item.fileId).filter(Boolean))];

    if (fileIds.length) {
      try {
        await cloud.deleteFile({ fileList: fileIds });
      } catch (err) {
        console.warn('[mediaStore] delete cloud files failed:', errorMessage(err));
        await Promise.all(items.map((item) => db.collection(MEDIA_COLLECTION).doc(item._id).update({
          data: {
            deleteAttempts: _.inc(1),
            lastError: errorMessage(err).slice(0, 500),
            updatedAt: db.serverDate(),
          },
        }).catch(() => {})));
        return { deleted: 0, error: errorMessage(err) };
      }
    }

    await Promise.all(items.map((item) => db.collection(MEDIA_COLLECTION).doc(item._id).update({
      data: {
        status: 'DELETED',
        deletedAt: db.serverDate(),
        deleteReason: reason,
        updatedAt: db.serverDate(),
      },
    }).catch((err) => {
      console.warn('[mediaStore] mark media deleted failed:', errorMessage(err));
    })));

    return { deleted: fileIds.length };
  } catch (err) {
    if (isMissingCollectionError(err)) return { deleted: 0, skipped: true };
    throw err;
  }
}

module.exports = {
  MEDIA_COLLECTION,
  MEDIA_TTL_MS,
  createExpireAt,
  registerMediaFile,
  deleteJobMedia,
};
