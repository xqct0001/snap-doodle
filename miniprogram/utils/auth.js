const api = require('./api');
const localJobs = require('./localJobs');

const STORAGE_KEY = 'snapdoodleAuth';

let currentAuth = null;
let loginPromise = null;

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

async function ensureLogin(options = {}) {
  const cached = getAuth();
  if (cached && cached.user && cached.user.userKey && !options.refresh) {
    return cached;
  }
  return login(options.profile || {});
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
  logoutLocal,
};
