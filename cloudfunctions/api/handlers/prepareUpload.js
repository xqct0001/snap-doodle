const cloud = require('wx-server-sdk');
const crypto = require('crypto');
const { requireAuth } = require('../middleware/auth');
const { buildUserKey } = require('./userIdentity');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const UPLOAD_TICKET_TTL_MS = 30 * 60 * 1000;

const EXT_MAP = {
  '.png': '.png',
  '.webp': '.webp',
  '.jpg': '.jpg',
  '.jpeg': '.jpg',
};

function normalizeExt(value) {
  const raw = String(value || '').toLowerCase();
  return EXT_MAP[raw] || '.jpg';
}

function buildTicketId(openId, jobId) {
  return crypto
    .createHash('sha1')
    .update(`${openId}:${jobId}:${Date.now()}:${Math.random()}`)
    .digest('hex');
}

function isMissingCollectionError(err) {
  return Boolean(err && err.message && err.message.includes('database collection not exists'));
}

module.exports = async (params) => {
  const authContext = requireAuth(params.authContext);
  const jobId = String(params.jobId || '').trim();
  const userKey = buildUserKey(authContext.openId);
  const ext = normalizeExt(params.ext);
  const cloudPath = `uploads/${userKey}/${jobId}_source${ext}`;
  const uploadTicket = buildTicketId(authContext.openId, jobId);

  try {
    await db.collection('uploadTickets').doc(uploadTicket).set({
      data: {
        uploadTicket,
        openId: authContext.openId,
        userKey,
        jobId,
        cloudPath,
        status: 'PENDING',
        expireAt: new Date(Date.now() + UPLOAD_TICKET_TTL_MS),
        createdAt: db.serverDate(),
        updatedAt: db.serverDate(),
      },
    });
  } catch (err) {
    if (isMissingCollectionError(err)) {
      throw Object.assign(new Error('uploadTickets collection missing; run initDB'), { code: 3002 });
    }
    throw err;
  }

  return {
    jobId,
    uploadTicket,
    cloudPath,
  };
};
