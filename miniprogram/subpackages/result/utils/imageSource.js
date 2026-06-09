const { initCloud } = require('../../../utils/cloud');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function safeDecode(value) {
  if (!value || typeof value !== 'string') return value || '';
  try {
    return decodeURIComponent(value);
  } catch (_) {
    return value;
  }
}

function normalizeImageRef(value) {
  return safeDecode(value || '');
}

function isCloudFile(value) {
  const normalized = normalizeImageRef(value).toLowerCase();
  return normalized.startsWith('cloud://') || normalized.startsWith('cloud%3a%2f%2f');
}

function isHttpSource(value) {
  const normalized = normalizeImageRef(value).toLowerCase();
  return normalized.startsWith('http://') || normalized.startsWith('https://');
}

function isRenderableImageSource(value) {
  const normalized = normalizeImageRef(value);
  return typeof value === 'string' && !!normalized && !isCloudFile(normalized);
}

function isLocalSource(value) {
  return isRenderableImageSource(value) && !isHttpSource(value);
}

function fsAccess(path) {
  if (!path) return Promise.resolve(false);
  const fs = wx.getFileSystemManager();
  return new Promise((resolve) => {
    fs.access({
      path,
      success: () => resolve(true),
      fail: () => resolve(false),
    });
  });
}

async function resolveCloudFile(fileId, retries = 3) {
  const normalizedFileId = normalizeImageRef(fileId);
  if (!normalizedFileId || !isCloudFile(normalizedFileId)) return '';

  for (let i = 0; i < retries; i += 1) {
    try {
      if (!initCloud()) return '';
      const res = await wx.cloud.getTempFileURL({ fileList: [normalizedFileId] });
      const item = res.fileList && res.fileList[0] ? res.fileList[0] : null;
      if (item && item.tempFileURL && (!item.status || item.status === 0)) {
        return item.tempFileURL;
      }
    } catch (_) {}
    if (i < retries - 1) await sleep(800);
  }

  return '';
}

async function resolveImageSource(fileId, localPath = '', options = {}) {
  const normalizedLocalPath = normalizeImageRef(localPath);
  const normalizedFileId = normalizeImageRef(fileId);
  const retries = options.retries || 3;

  if (isLocalSource(normalizedLocalPath) && await fsAccess(normalizedLocalPath)) {
    return normalizedLocalPath;
  }

  if (isHttpSource(normalizedLocalPath)) {
    return normalizedLocalPath;
  }

  if (isLocalSource(normalizedFileId) && await fsAccess(normalizedFileId)) {
    return normalizedFileId;
  }

  if (isHttpSource(normalizedFileId)) {
    return normalizedFileId;
  }

  return resolveCloudFile(normalizedFileId || normalizedLocalPath, retries);
}

function saveImageToAlbum(url) {
  const imageUrl = normalizeImageRef(url);
  return new Promise((resolve, reject) => {
    const doSave = (filePath) => {
      wx.saveImageToPhotosAlbum({
        filePath,
        success: resolve,
        fail: reject,
      });
    };

    if (!imageUrl) {
      reject(new Error('empty image url'));
      return;
    }

    if (!isHttpSource(imageUrl)) {
      doSave(imageUrl);
      return;
    }

    wx.downloadFile({
      url: imageUrl,
      success: (res) => {
        if (res.statusCode !== 200 || !res.tempFilePath) {
          reject(new Error(`download status ${res.statusCode || 0}`));
          return;
        }
        doSave(res.tempFilePath);
      },
      fail: reject,
    });
  });
}

module.exports = {
  safeDecode,
  normalizeImageRef,
  isCloudFile,
  isHttpSource,
  isRenderableImageSource,
  resolveImageSource,
  saveImageToAlbum,
};
