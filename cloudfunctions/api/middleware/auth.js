let _cloud = null;

function getCloud() {
  if (!_cloud) {
    _cloud = require('wx-server-sdk');
    _cloud.init({ env: _cloud.DYNAMIC_CURRENT_ENV });
  }
  return _cloud;
}

function getOpenId() {
  const { OPENID } = getCloud().getWXContext();
  return OPENID;
}

function getAuthContext() {
  const { OPENID, APPID, UNIONID } = getCloud().getWXContext();
  return {
    openId: OPENID || '',
    appId: APPID || '',
    unionId: UNIONID || '',
  };
}

function requireAuth(authContext) {
  if (!authContext || !authContext.openId) {
    throw Object.assign(new Error('Authentication required'), { code: 1003 });
  }
  return authContext;
}

module.exports = { getOpenId, getAuthContext, requireAuth };
