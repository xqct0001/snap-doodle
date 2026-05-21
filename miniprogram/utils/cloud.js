const CLOUD_ENV = 'cloud1-d0ga0f2se408e0548';

let initialized = false;

function initCloud() {
  if (!wx.cloud) {
    console.error('Please use base library 2.2.3 or above');
    return false;
  }

  if (!initialized) {
    wx.cloud.init({
      env: CLOUD_ENV,
      traceUser: true,
    });
    initialized = true;
  }

  return true;
}

module.exports = {
  CLOUD_ENV,
  initCloud,
};
