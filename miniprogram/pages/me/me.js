const auth = require('../../utils/auth');
const localJobs = require('../../utils/localJobs');
const { initCloud } = require('../../utils/cloud');

function normalizeUser(authState) {
  const user = authState && authState.user ? authState.user : {};
  const profile = user.profile || {};
  return {
    userKey: user.userKey || '',
    shortUserKey: user.userKey ? user.userKey.slice(-8) : '',
    nickName: profile.nickName || '',
    avatarUrl: profile.avatarUrl || '',
    creditsBalance: Number(user.creditsBalance || 0),
    creditsGranted: Number(user.creditsGranted || 0),
    creditsUsed: Number(user.creditsUsed || 0),
    totalJobs: Number(user.totalJobs || 0),
    successJobs: Number(user.successJobs || 0),
  };
}

Page({
  data: {
    loading: false,
    saving: false,
    user: normalizeUser(null),
    draftNickName: '',
    draftAvatarUrl: '',
    profileDirty: false,
    localStats: localJobs.stats(),
  },

  onShow() {
    this.loadMe();
  },

  async loadMe() {
    if (this.data.loading) return;
    this.setData({ loading: true });
    try {
      const authState = await auth.refreshMe();
      const user = normalizeUser(authState);
      this.setData({
        user,
        draftNickName: user.nickName,
        draftAvatarUrl: user.avatarUrl,
        profileDirty: false,
        localStats: localJobs.stats(),
      });
    } catch (err) {
      console.warn('[me] load failed', err);
      if (err && err.code === 'LOGIN_REQUIRED') {
        wx.navigateTo({ url: '/pages/login/login' });
        return;
      }
      wx.showToast({ title: '加载失败', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  onChooseAvatar(e) {
    const avatarUrl = e.detail && e.detail.avatarUrl ? e.detail.avatarUrl : '';
    if (avatarUrl) this.markDirty({ draftAvatarUrl: avatarUrl });
  },

  markDirty(patch = {}) {
    const nextNickName = Object.prototype.hasOwnProperty.call(patch, 'draftNickName')
      ? patch.draftNickName
      : this.data.draftNickName;
    const nextAvatarUrl = Object.prototype.hasOwnProperty.call(patch, 'draftAvatarUrl')
      ? patch.draftAvatarUrl
      : this.data.draftAvatarUrl;
    this.setData({
      ...patch,
      profileDirty: nextNickName !== this.data.user.nickName || nextAvatarUrl !== this.data.user.avatarUrl,
    });
  },

  onNicknameInput(e) {
    const value = e.detail.value || '';
    this.markDirty({ draftNickName: value });
  },

  async uploadAvatarIfNeeded(path) {
    if (!path || path.startsWith('cloud://') || path.startsWith('https://')) return path;
    if (!initCloud()) throw new Error('云环境不可用');
    const extMatch = String(path).split('?')[0].match(/\.[a-zA-Z0-9]+$/);
    const ext = extMatch ? extMatch[0].toLowerCase() : '.jpg';
    const userKey = String(this.data.user.userKey || 'user').replace(/[^a-zA-Z0-9_-]/g, '');
    const cloudPath = `avatars/${userKey || 'user'}_${Date.now()}${ext}`;
    const res = await wx.cloud.uploadFile({ cloudPath, filePath: path });
    return res.fileID || '';
  },

  async onSaveProfile() {
    if (this.data.saving) return;
    this.setData({ saving: true });
    try {
      const avatarUrl = await this.uploadAvatarIfNeeded(this.data.draftAvatarUrl);
      const authState = await auth.updateProfile({
        nickName: this.data.draftNickName,
        avatarUrl,
      });
      const user = normalizeUser(authState);
      this.setData({
        user,
        draftNickName: user.nickName,
        draftAvatarUrl: user.avatarUrl,
        profileDirty: false,
      });
      wx.showToast({ title: '已保存', icon: 'success' });
    } catch (err) {
      console.warn('[me] save failed', err);
      if (err && err.code === 'LOGIN_REQUIRED') {
        wx.navigateTo({ url: '/pages/login/login' });
        return;
      }
      wx.showToast({ title: '保存失败', icon: 'none' });
    } finally {
      this.setData({ saving: false });
    }
  },

  onRefresh() {
    this.loadMe();
  },

  onGoCreate() {
    wx.switchTab({ url: '/pages/index/index' });
  },
});
