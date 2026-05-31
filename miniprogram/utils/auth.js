const api = require('./api');
const localJobs = require('./localJobs');

const STORAGE_KEY = 'snapdoodleAuth';

let currentAuth = null;
let loginPromise = null;

function loginRequiredError() {
  return Object.assign(new Error('请先登录'), { code: 'LOGIN_REQUIRED' });
}

function readStoredAuth() {
  try {
    const value = wx.getStorageSync(STORAGE_KEY);
    return value && value.user && value.user.userKey ? value : null;
  } catch (_) {
    return null;
  }
}

function writeStoredAuth(auth) {
  currentAuth = auth;
  try {
    wx.setStorageSync(STORAGE_KEY, auth);
  } catch (_) {}
  const app = typeof getApp === 'function' ? getApp() : null;
  if (app && app.globalData) app.globalData.auth = auth;
  if (auth && auth.user && auth.user.userKey) {
    localJobs.migrateLegacyJobs(auth.user.userKey);
  }
}

function restore() {
  const auth = readStoredAuth();
  if (auth) writeStoredAuth(auth);
  return auth;
}

function getAuth() {
  if (currentAuth) return currentAuth;
  currentAuth = readStoredAuth();
  return currentAuth;
}

function getUserKey() {
  const auth = getAuth();
  return auth && auth.user ? auth.user.userKey : '';
}

async function login(profile = {}) {
  if (loginPromise) return loginPromise;
  loginPromise = api.login(profile)
    .then((res) => {
      const auth = {
        user: res.user,
        loggedInAt: new Date().toISOString(),
      };
      writeStoredAuth(auth);
      return auth;
    })
    .finally(() => {
      loginPromise = null;
    });
  return loginPromise;
}

async function refreshMe() {
  const cached = getAuth();
  if (!cached || !cached.user || !cached.user.userKey) {
    throw loginRequiredError();
  }
  const res = await api.getMe();
  const auth = {
    user: res.user,
    loggedInAt: new Date().toISOString(),
  };
  writeStoredAuth(auth);
  return auth;
}

async function updateProfile(profile = {}) {
  const cached = getAuth();
  if (!cached || !cached.user || !cached.user.userKey) {
    throw loginRequiredError();
  }
  const res = await api.updateProfile(profile);
  const auth = {
    user: res.user,
    loggedInAt: new Date().toISOString(),
  };
  writeStoredAuth(auth);
  return auth;
}

async function ensureLogin(options = {}) {
  const cached = getAuth();
  if (cached && cached.user && cached.user.userKey && !options.refresh) {
    return cached;
  }
  if (options.explicit === true || options.refresh === true) {
    return login(options.profile || {});
  }
  throw loginRequiredError();
}

function logoutLocal() {
  currentAuth = null;
  try {
    wx.removeStorageSync(STORAGE_KEY);
  } catch (_) {}
  const app = typeof getApp === 'function' ? getApp() : null;
  if (app && app.globalData) app.globalData.auth = null;
}

module.exports = {
  STORAGE_KEY,
  restore,
  getAuth,
  getUserKey,
  ensureLogin,
  login,
  refreshMe,
  updateProfile,
  logoutLocal,
  loginRequiredError,
};
