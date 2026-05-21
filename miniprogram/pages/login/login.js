const auth = require('../../utils/auth');

Page({
  data: {
    loading: false,
    redirect: '',
  },

  onLoad(options) {
    this.setData({
      redirect: decodeURIComponent(options.redirect || ''),
    });
  },

  async onLogin() {
    if (this.data.loading) return;
    this.setData({ loading: true });
    try {
      await auth.ensureLogin({ refresh: true });
      wx.showToast({ title: '登录成功', icon: 'success' });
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
      wx.showToast({ title: '登录失败，请稍后再试', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },
});
