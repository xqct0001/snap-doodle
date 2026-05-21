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
  getStyles,
  generate,
  getJob,
  getHistory,
  deleteJob,
};
