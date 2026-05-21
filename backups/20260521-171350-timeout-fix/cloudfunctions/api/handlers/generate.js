const cloud = require('wx-server-sdk');
const fs = require('fs');
const path = require('path');
const prompts = require('../prompts');
const modelRouter = require('../modelRouter');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

function isMissingCollectionError(err) {
  return Boolean(err && err.message && err.message.includes('database collection not exists'));
}

function extFromFileId(fileId) {
  const cleaned = String(fileId || '').split('?')[0];
  const ext = path.extname(cleaned).toLowerCase();
  return ext || '.jpg';
}

function guessMimeType(filename) {
  const ext = path.extname(filename || '').toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

async function downloadBufferFromUrl(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download source image: ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

function readDownloadedFile(result) {
  if (result && result.fileContent) {
    return Buffer.isBuffer(result.fileContent)
      ? result.fileContent
      : Buffer.from(result.fileContent);
  }
  if (result && result.tempFilePath) {
    return fs.readFileSync(result.tempFilePath);
  }
  return null;
}

async function getSourceImageBuffer(imageFileId) {
  try {
    const downloaded = await cloud.downloadFile({ fileID: imageFileId });
    const fileBuffer = readDownloadedFile(downloaded);
    if (fileBuffer) return fileBuffer;
  } catch (_) {}

  const originalUrlRes = await cloud.getTempFileURL({ fileList: [imageFileId] });
  const originalUrl = originalUrlRes.fileList && originalUrlRes.fileList[0]
    ? originalUrlRes.fileList[0].tempFileURL
    : '';

  if (!originalUrl) throw new Error('Source image URL is empty');
  return downloadBufferFromUrl(originalUrl);
}

// Calls the dedicated contentCheck cloud function which has the security.imgSecCheck permission.
// Returns true if the image passes (or if the check is unavailable), false if rejected.
async function checkImageContent(imageFileId) {
  try {
    const res = await cloud.callFunction({
      name: 'contentCheck',
      data: { imageFileId },
    });
    const result = res && res.result;
    if (result && result.code === 0 && result.data) {
      if (!result.data.passed && !result.data.degraded) {
        return false;
      }
    }
    return true;
  } catch (err) {
    // Content check unavailable — fail open and log so the operator can investigate.
    console.warn('contentCheck call failed, allowing through:', err && err.message);
    return true;
  }
}

async function safeAddJob(data) {
  try {
    await db.collection('jobs').add({ data });
  } catch (err) {
    if (!isMissingCollectionError(err)) throw err;
  }
}

async function safeUpdateJob(jobId, data) {
  try {
    await db.collection('jobs').where({ jobId }).update({ data });
  } catch (err) {
    if (!isMissingCollectionError(err)) throw err;
  }
}

module.exports = async (params) => {
  const { styleId, imageFileId, openId } = params;
  const style = prompts.getStyle(styleId);

  if (!style || !style.isActive) {
    throw Object.assign(new Error('Style not found or inactive'), { code: 1002 });
  }

  // Content moderation before any processing
  const passed = await checkImageContent(imageFileId);
  if (!passed) {
    throw Object.assign(new Error('Image did not pass content review'), { code: 2001 });
  }

  const jobId = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const startTime = Date.now();

  await safeAddJob({
    jobId,
    openId,
    styleId,
    originalFileId: imageFileId,
    status: 'PROCESSING',
    modelUsed: style.modelPrefer || 'gpt-image-2',
    retryCount: 0,
    createdAt: db.serverDate(),
  });

  try {
    const originalBuffer = await getSourceImageBuffer(imageFileId);
    const originalFilename = `source${extFromFileId(imageFileId)}`;

    const aiResult = await modelRouter.call(style, {
      buffer: originalBuffer,
      filename: originalFilename,
      mimeType: guessMimeType(originalFilename),
    });

    const cloudPath = `outputs/${openId || 'anonymous'}/${jobId}_result.png`;
    const uploadRes = await cloud.uploadFile({
      cloudPath,
      fileContent: aiResult.imageBuffer,
    });

    const duration = Date.now() - startTime;

    await safeUpdateJob(jobId, {
      status: 'SUCCESS',
      resultFileId: uploadRes.fileID,
      duration,
      modelUsed: aiResult.model,
    });

    return {
      jobId,
      resultFileId: uploadRes.fileID,
      originalFileId: imageFileId,
      styleId,
      status: 'SUCCESS',
      duration,
    };
  } catch (err) {
    await safeUpdateJob(jobId, {
      status: 'FAILED',
      errorMessage: err.message || 'Generate failed',
      duration: Date.now() - startTime,
    });
    throw err;
  }
};
