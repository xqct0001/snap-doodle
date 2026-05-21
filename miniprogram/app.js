const { initCloud } = require('./utils/cloud');
const auth = require('./utils/auth');

App({
  onLaunch() {
    if (typeof wx.setNetworkTimeout === 'function') {
      wx.setNetworkTimeout({
        request: 180000,
        uploadFile: 180000,
        downloadFile: 180000,
        connectSocket: 180000,
      });
    }

    initCloud();
    auth.restore();
  },

  globalData: {
    // localQueueState is initialised on demand by history.js drainPendingJobs.
  },
});
