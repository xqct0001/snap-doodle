const { initCloud } = require('./cloud');

const STORAGE_KEY = 'stylePreviewCacheIndex:v1';
const CACHE_ROOT = `${wx.env.USER_DATA_PATH}/snapdoodle-image-cache`;
const CACHE_DIR = `${CACHE_ROOT}/v1`;
const MAX_CACHE_BYTES = 50 * 1024 * 1024;
const MAX_CONCURRENCY = 3;
const FAILURE_TTL = 5 * 60 * 1000;

const inflight = {};
let activeDownloads = 0;
const queue = [];

function now() {
  return Date.now();
}

function readIndex() {
  try {
    const value = wx.getStorageSync(STORAGE_KEY);
    return value && typeof value === 'object' ? value : {};
  } catch (_) {
    return {};
  }
}

function writeIndex(index) {
  try {
    wx.setStorageSync(STORAGE_KEY, index || {});
  } catch (_) {}
}

function hashText(input) {
  let hash = 2166136261;
  const text = String(input || '');
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return (hash >>> 0).toString(16);
}

function isCloudFile(src) {
  return typeof src === 'string' && src.startsWith('cloud://');
}

function isRenderableSource(src) {
  const lower = String(src || '').toLowerCase();
  return typeof src === 'string'
    && src
    && !isCloudFile(src)
    && !lower.startsWith('http://')
    && !lower.startsWith('https://');
}

function fallbackPreview(style) {
  return isRenderableSource(style.localPreviewImage) ? style.localPreviewImage : '';
}

function getExtension(src) {
  const clean = String(src || '').split('?')[0].toLowerCase();
  const match = clean.match(/\.([a-z0-9]+)$/);
  const ext = match ? match[1] : 'jpg';
  return ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'jpg';
}

function buildCacheKey(style) {
  const version = style.version || style.updatedAt || style.previewImage || '';
  const source = style.previewSourceFileId || style.previewImage || '';
  return `style-cover:${style.styleId || hashText(source)}:${version}:${hashText(source)}`;
}

function buildCachePath(style) {
  const key = buildCacheKey(style);
  const ext = getExtension(style.previewImage);
  return `${CACHE_DIR}/${hashText(key)}.${ext}`;
}

function fsAccess(path) {
  const fs = wx.getFileSystemManager();
  return new Promise((resolve) => {
    fs.access({
      path,
      success: () => resolve(true),
      fail: () => resolve(false),
    });
  });
}

function ensureDir(path) {
  const fs = wx.getFileSystemManager();
  return new Promise((resolve) => {
    fs.mkdir({
      dirPath: path,
      recursive: true,
      success: () => resolve(true),
      fail: () => resolve(false),
    });
  });
}

function removeFile(path) {
  const fs = wx.getFileSystemManager();
  return new Promise((resolve) => {
    if (!path) {
      resolve(false);
      return;
    }
    fs.unlink({
      filePath: path,
      success: () => resolve(true),
      fail: () => resolve(false),
    });
  });
}

function getFileInfo(path) {
  const fs = wx.getFileSystemManager();
  return new Promise((resolve) => {
    fs.getFileInfo({
      filePath: path,
      success: (res) => resolve(res || null),
      fail: () => resolve(null),
    });
  });
}

function downloadToPath(url, path) {
  return new Promise((resolve, reject) => {
    wx.downloadFile({
      url,
      filePath: path,
      success: (res) => {
        if (res.statusCode === 200 && res.filePath) {
          resolve(res.filePath);
          return;
        }
        reject(new Error(`download status ${res.statusCode || 0}`));
      },
      fail: reject,
    });
  });
}

function enqueue(task) {
  return new Promise((resolve, reject) => {
    queue.push({ task, resolve, reject });
    drainQueue();
  });
}

function drainQueue() {
  while (activeDownloads < MAX_CONCURRENCY && queue.length) {
    const item = queue.shift();
    activeDownloads += 1;
    item.task()
      .then(item.resolve)
      .catch(item.reject)
      .finally(() => {
        activeDownloads -= 1;
        drainQueue();
      });
  }
}

async function pruneCache(extraBytes = 0) {
  const index = readIndex();
  const entries = Object.keys(index).map((key) => ({ key, ...index[key] }));
  let total = entries.reduce((sum, item) => sum + (item.size || 0), 0) + extraBytes;
  if (total <= MAX_CACHE_BYTES) return;

  const sorted = entries.sort((a, b) => (a.lastAccess || 0) - (b.lastAccess || 0));
  for (const item of sorted) {
    if (total <= MAX_CACHE_BYTES) break;
    await removeFile(item.path);
    total -= item.size || 0;
    delete index[item.key];
  }
  writeIndex(index);
}

function shouldSkipFailed(entry) {
  return entry && entry.failedAt && now() - entry.failedAt < FAILURE_TTL;
}

async function readCachedPath(style) {
  const index = readIndex();
  const key = buildCacheKey(style);
  const entry = index[key];
  if (!entry || !entry.path) return '';

  const exists = await fsAccess(entry.path);
  if (!exists) {
    delete index[key];
    writeIndex(index);
    return '';
  }

  entry.lastAccess = now();
  index[key] = entry;
  writeIndex(index);
  return entry.path;
}

async function writeFailure(style) {
  const index = readIndex();
  const key = buildCacheKey(style);
  index[key] = {
    ...(index[key] || {}),
    key,
    sourceFileId: style.previewImage || '',
    failedAt: now(),
  };
  writeIndex(index);
}

async function cacheOne(style, url) {
  const key = buildCacheKey(style);
  if (inflight[key]) return inflight[key];

  const run = enqueue(async () => {
    const index = readIndex();
    if (shouldSkipFailed(index[key])) return '';

    const cached = await readCachedPath(style);
    if (cached) return cached;

    await ensureDir(CACHE_ROOT);
    const dirReady = await ensureDir(CACHE_DIR);
    if (!dirReady || !url || !url.startsWith('http')) return '';

    const finalPath = buildCachePath(style);
    const partPath = `${finalPath}.part`;
    await removeFile(partPath);
    await removeFile(finalPath);

    try {
      await downloadToPath(url, partPath);
      const info = await getFileInfo(partPath);
      if (!info || !info.size) throw new Error('downloaded file is empty');

      const fs = wx.getFileSystemManager();
      await new Promise((resolve, reject) => {
        fs.rename({
          oldPath: partPath,
          newPath: finalPath,
          success: resolve,
          fail: reject,
        });
      });

      await pruneCache(info.size);
      const nextIndex = readIndex();
      nextIndex[key] = {
        key,
        path: finalPath,
        size: info.size,
        kind: 'style-cover',
        sourceFileId: style.previewImage || '',
        version: style.version || style.updatedAt || '',
        createdAt: now(),
        lastAccess: now(),
      };
      writeIndex(nextIndex);
      return finalPath;
    } catch (err) {
      await removeFile(partPath);
      await writeFailure(style);
      return '';
    }
  });

  inflight[key] = run.finally(() => {
    delete inflight[key];
  });
  return inflight[key];
}

async function resolveTempUrls(styles, batchLimit) {
  const fileIds = styles
    .map((item) => item.previewImage)
    .filter(isCloudFile)
    .slice(0, batchLimit);

  if (!fileIds.length || !initCloud()) return {};

  try {
    const res = await wx.cloud.getTempFileURL({ fileList: fileIds });
    const urlMap = {};
    (res.fileList || []).forEach((file) => {
      if (file.fileID && file.tempFileURL && (!file.status || file.status === 0)) {
        urlMap[file.fileID] = file.tempFileURL;
      }
    });
    return urlMap;
  } catch (_) {
    return {};
  }
}

async function resolveStylePreviewImages(styles, options = {}) {
  const list = Array.isArray(styles) ? styles : [];
  const batchLimit = options.batchLimit || 30;
  const onCached = typeof options.onCached === 'function' ? options.onCached : null;
  const cachedMap = {};

  await Promise.all(list.map(async (style) => {
    if (!isCloudFile(style.previewImage)) return;
    const cached = await readCachedPath(style);
    if (cached) cachedMap[style.previewImage] = cached;
  }));

  const tempMap = await resolveTempUrls(
    list.filter((style) => !cachedMap[style.previewImage]),
    batchLimit
  );

  const resolved = list.map((style) => {
    const source = style.previewImage || '';
    const isCloud = isCloudFile(source);
    const fallback = fallbackPreview(style);
    return {
      ...style,
      previewImage: cachedMap[source]
        || (isCloud ? (tempMap[source] || fallback) : (isRenderableSource(source) ? source : fallback)),
      previewRemoteUrl: tempMap[source] || '',
      previewSourceFileId: source,
    };
  });

  const downloads = list
    .filter((style) => isCloudFile(style.previewImage) && !cachedMap[style.previewImage] && tempMap[style.previewImage])
    .map((style) => cacheOne(style, tempMap[style.previewImage]));

  if (downloads.length && onCached) {
    Promise.all(downloads).then(() => {
      resolveStylePreviewImages(list, { batchLimit, onCached: null })
        .then(onCached)
        .catch(() => {});
    }).catch(() => {});
  }

  return resolved;
}

async function clearStylePreviewCache() {
  const index = readIndex();
  await Promise.all(Object.keys(index).map((key) => removeFile(index[key].path)));
  writeIndex({});
}

module.exports = {
  resolveStylePreviewImages,
  clearStylePreviewCache,
};
