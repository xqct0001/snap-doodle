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
    || msg.includes('timed out')
    || msg.includes('resource server timeout')
    || msg.includes('request:fail timeout')
    || msg.includes('cloud.callfunction:fail timeout')
    || msg.includes('-404010')
    || msg.includes('-504002')
    || msg.includes('function execution timeout')
    || msg.includes('execution timeout')
    || msg.includes('deadline exceeded')
    || msg.includes('exceed the maximum')
    || msg.includes('result expired timeout for result fetching')
    || (msg.includes('cloud.callfunction') && msg.includes('timeout'));
};

const isJobGoneError = (err) => {
  const msg = getErrorText(err).toLowerCase();
  return (err && err.code === 1004)
    || msg.includes('not_found')
    || msg.includes('not found');
};

const getStyles = () => {
  return callFunction('getStyles');
};

const getImageModels = () => {
  return callFunction('getImageModels');
};

const getCreationConfig = () => {
  return callFunction('getCreationConfig');
};

const login = (profile = {}) => {
  return callFunction('login', { profile });
};

const getMe = () => {
  return callFunction('getMe');
};

const updateProfile = (profile = {}) => {
  return callFunction('updateProfile', { profile });
};

const prepareUpload = (jobId, ext = '.jpg') => {
  return callFunction('prepareUpload', { jobId, ext });
};

const generate = (styleId, imageFileId = '', clientJobId = '', uploadTicket = '', options = {}) => {
  return callFunction('generate', {
    styleId,
    imageFileId,
    clientJobId,
    uploadTicket,
    prompt: options.prompt || '',
    modelId: options.modelId || '',
    aspectRatio: options.aspectRatio || '',
    imageControl: options.imageControl || '',
    quality: options.quality || '',
    background: options.background || '',
    imageDetail: options.imageDetail || '',
  });
};

const getJob = (jobId) => {
  return callFunction('getJob', { jobId });
};

const getHistory = (pageSize = 20, cursor = null) => {
  return callFunction('getHistory', { pageSize, cursor });
};

const deleteJob = async (jobId) => {
  try {
    return await callFunction('deleteJob', { jobId });
  } catch (err) {
    if (isJobGoneError(err)) {
      return { jobId, status: 'DELETED', notFound: true };
    }
    throw err;
  }
};

const markLocalResultLost = (jobId) => {
  return callFunction('markLocalResultLost', { jobId });
};

module.exports = {
  getErrorText,
  isRecoverableTimeoutError,
  login,
  getMe,
  updateProfile,
  prepareUpload,
  getStyles,
  getImageModels,
  getCreationConfig,
  generate,
  getJob,
  getHistory,
  deleteJob,
  markLocalResultLost,
};
