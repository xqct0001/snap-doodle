const { initCloud } = require('./cloud');

const callFunction = (action, data = {}) => {
  return new Promise((resolve, reject) => {
    if (!initCloud()) {
      reject(new Error('Cloud unavailable'));
      return;
    }

    wx.cloud.callFunction({
      name: 'api',
      data: { action, ...data },
      success: (res) => {
        if (res.result && res.result.code === 0) {
          resolve(res.result.data !== undefined ? res.result.data : res.result);
        } else {
          reject(res.result || res);
        }
      },
      fail: reject,
    });
  });
};

const getErrorText = (err) => {
  if (!err) return '';
  if (typeof err === 'string') return err;
  return err.message || err.errMsg || JSON.stringify(err);
};

const isRecoverableTimeoutError = (err) => {
  const msg = getErrorText(err).toLowerCase();
  return msg.includes('-501002')
    || msg.includes('esockettimedout')
    || msg.includes('resource server timeout')
    || msg.includes('request:fail timeout')
    || msg.includes('cloud.callfunction:fail timeout')
    || msg.includes('-404010')
    || msg.includes('result expired timeout for result fetching')
    || (msg.includes('cloud.callfunction') && msg.includes('timeout'));
};

const getStyles = () => {
  return callFunction('getStyles');
};

const generate = (styleId, imageFileId, clientJobId = '') => {
  return callFunction('generate', { styleId, imageFileId, clientJobId });
};

const getJob = (jobId) => {
  return callFunction('getJob', { jobId });
};

const getHistory = (pageSize = 20, cursor = null) => {
  return callFunction('getHistory', { pageSize, cursor });
};

const deleteJob = (jobId) => {
  return callFunction('deleteJob', { jobId });
};

module.exports = {
  getErrorText,
  isRecoverableTimeoutError,
  getStyles,
  generate,
  getJob,
  getHistory,
  deleteJob,
};
