const cloud = require('wx-server-sdk');
const { requireAuth } = require('../middleware/auth');
const { buildUserKey, publicUser } = require('./userIdentity');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

function isMissingCollectionError(err) {
  return Boolean(err && err.message && err.message.includes('database collection not exists'));
}

function isMissingDocumentError(err) {
  const msg = err && err.message ? err.message.toLowerCase() : '';
  return msg.includes('document not exists') || msg.includes('document does not exist') || msg.includes('not found');
}

function normalizeProfile(profile = {}) {
  return {
    nickName: String(profile.nickName || '').slice(0, 60),
    avatarUrl: String(profile.avatarUrl || '').slice(0, 500),
  };
}

module.exports = async (params) => {
  const authContext = requireAuth(params.authContext);
  const userKey = buildUserKey(authContext.openId);
  const profile = normalizeProfile(params.profile || {});
  const now = db.serverDate();
  const data = {
    userKey,
    openId: authContext.openId,
    appId: authContext.appId || '',
    unionId: authContext.unionId || '',
    profile,
    lastLoginAt: now,
    updatedAt: now,
  };

  try {
    try {
      const existing = await db.collection('users').doc(userKey).get();
      if (existing && existing.data) {
        await db.collection('users').doc(userKey).update({ data });
      } else {
        await db.collection('users').doc(userKey).set({
          data: {
            ...data,
            createdAt: now,
          },
        });
      }
    } catch (err) {
      if (!isMissingDocumentError(err)) throw err;
      await db.collection('users').doc(userKey).set({
        data: {
          ...data,
          createdAt: now,
        },
      });
    }
  } catch (err) {
    if (isMissingCollectionError(err)) {
      throw Object.assign(new Error('users collection missing; run initDB'), { code: 3002 });
    }
    throw err;
  }

  return {
    user: {
      ...publicUser(authContext),
      profile,
    },
  };
};
