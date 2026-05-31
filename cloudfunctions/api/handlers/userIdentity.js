const crypto = require('crypto');

function buildUserKey(openId) {
  return crypto.createHash('sha1').update(String(openId || '')).digest('hex');
}

function publicUser(authContext) {
  return {
    userKey: buildUserKey(authContext.openId),
    appId: authContext.appId || '',
    hasUnionId: !!authContext.unionId,
  };
}

module.exports = {
  buildUserKey,
  publicUser,
};
