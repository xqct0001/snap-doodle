const auth = require('../../utils/auth');
const api = require('../../utils/api');

Page({
  data: {
    loading: false,
    redirect: '',
    errorText: '',
  },

  onLoad(options) {
    this.setData({
      redirect: decodeURIComponent(options.redirect || ''),
    });
  },

  async onLogin() {
    if (this.data.loading) return;
    this.setData({ loading: true, errorText: '' });
    try {
      await auth.login();
      wx.showToast({ title: '已开启，可以开始创作', icon: 'success' });
      const redirect = this.data.redirect;
      if (redirect) {
        wx.redirectTo({
          url: redirect,
          fail: () => wx.switchTab({ url: '/pages/index/index' }),
        });
      } else {
        wx.navigateBack({
          fail: () => wx.switchTab({ url: '/pages/index/index' }),
        });
      }
    } catch (err) {
      console.warn('[login] failed', err);
      const detail = api.getErrorText(err);
      this.setData({
        errorText: detail
          ? `开启失败：${detail}`
          : '开启失败，请检查网络后重试。',
      });
      wx.showToast({ title: '开启失败', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  onSkip() {
    wx.switchTab({ url: '/pages/index/index' });
  },
});
