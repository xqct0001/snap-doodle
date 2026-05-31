const DIR = `${wx.env.USER_DATA_PATH}/snapdoodle`;

function ensureDir() {
  const fs = wx.getFileSystemManager();
  try {
    fs.accessSync(DIR);
  } catch (_) {
    try {
      fs.mkdirSync(DIR, true);
    } catch (err) {
      const msg = err && err.errMsg ? err.errMsg : '';
      if (!msg.includes('file already exists')) throw err;
    }
  }
}

function extFromPath(path, fallback = '.jpg') {
  const clean = String(path || '').split('?')[0];
  const match = clean.match(/\.[a-zA-Z0-9]+$/);
  return match ? match[0].toLowerCase() : fallback;
}

function writeBase64(base64, ext = '.png') {
  ensureDir();
  const fs = wx.getFileSystemManager();
  const filePath = `${DIR}/result_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext || '.png'}`;
  return new Promise((resolve, reject) => {
    fs.writeFile({
      filePath,
      data: base64,
      encoding: 'base64',
      success: () => resolve(filePath),
      fail: reject,
    });
  });
}

function persistTempFile(tempPath, prefix = 'image') {
  ensureDir();
  const fs = wx.getFileSystemManager();
  const destPath = `${DIR}/${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${extFromPath(tempPath)}`;
  return new Promise((resolve, reject) => {
    fs.copyFile({
      srcPath: tempPath,
      destPath,
      success: () => resolve(destPath),
      fail: reject,
    });
  });
}

function deleteLocalFile(path) {
  if (!path || !String(path).startsWith(wx.env.USER_DATA_PATH)) return Promise.resolve();
  const fs = wx.getFileSystemManager();
  return new Promise((resolve) => {
    fs.unlink({
      filePath: path,
      success: resolve,
      fail: resolve,
    });
  });
}

function fileExists(path) {
  if (!path) return false;
  const fs = wx.getFileSystemManager();
  try {
    fs.accessSync(path);
    return true;
  } catch (_) {
    return false;
  }
}

module.exports = {
  writeBase64,
  persistTempFile,
  deleteLocalFile,
  fileExists,
};
