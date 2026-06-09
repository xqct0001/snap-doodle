const cloud = require('wx-server-sdk');
const { requireAuth } = require('../middleware/auth');
const { publicUser } = require('./userIdentity');
const { ensureUser, publicUserDoc } = require('./userStore');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
function normalizeProfile(profile = {}) {
  const avatarUrl = String(profile.avatarUrl || '').trim();
  return {
    nickName: String(profile.nickName || '').trim().slice(0, 60),
    avatarUrl: avatarUrl.startsWith('cloud://') || avatarUrl.startsWith('https://')
      ? avatarUrl.slice(0, 500)
      : '',
  };
}

module.exports = async (params) => {
  const authContext = requireAuth(params.authContext);
  const profile = normalizeProfile(params.profile || {});
  const userDoc = await ensureUser(authContext, profile);

  return {
    user: {
      ...publicUser(authContext),
      ...publicUserDoc(userDoc),
    },
  };
};
