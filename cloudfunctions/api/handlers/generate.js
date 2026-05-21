const cloud = require('wx-server-sdk');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const prompts = require('../prompts');
const modelRouter = require('../modelRouter');
const { buildUserKey } = require('./userIdentity');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

function errorMessage(err) {
  return err && err.message ? err.message : String(err || 'unknown error');
}

function messageIncludes(err, parts) {
  const message = errorMessage(err).toLowerCase();
  return parts.some((part) => message.includes(part));
}

function isMissingCollectionError(err) {
  return messageIncludes(err, ['database collection not exists', 'collection not exists', 'collection not exist', 'collection does not exist']);
}

function isDuplicateJobError(err) {
  return messageIncludes(err, ['duplicate', 'already exists', 'already exist', 'e11000']);
}

function jobDbError(operation, err) {
  const missing = isMissingCollectionError(err);
  const message = missing
    ? `jobs collection missing during ${operation}; run initDB before generate`
    : `jobs database ${operation} failed: ${errorMessage(err)}`;

  return Object.assign(new Error(message), {
    code: missing ? 3002 : 3001,
    cause: err,
  });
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

function normalizeClientJobId(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function buildJobKey(openId, jobId) {
  return crypto.createHash('sha1').update(`${openId}:${jobId}`).digest('hex');
}

function getUpdateCount(result) {
  if (!result) return null;
  if (result.stats && typeof result.stats.updated === 'number') return result.stats.updated;
  if (typeof result.updated === 'number') return result.updated;
  if (typeof result.modified === 'number') return result.modified;
  return null;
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
    console.warn('contentCheck call failed, allowing through:', err && err.message);
    return true;
  }
}

async function getJobByOwner(jobId, openId) {
  try {
    const res = await db.collection('jobs').where({ jobId, openId }).limit(1).get();
    return res.data && res.data[0] ? res.data[0] : null;
  } catch (err) {
    throw jobDbError('read', err);
  }
}

async function createProcessingJob(data) {
  try {
    await db.collection('jobs').add({ data });
    return true;
  } catch (err) {
    if (isDuplicateJobError(err)) return false;
    throw jobDbError('create PROCESSING job', err);
  }
}

async function updateJobByOwner(jobId, openId, data, operation) {
  try {
    const result = await db.collection('jobs').where({
      jobId,
      openId,
      isDeleted: _.neq(true),
      status: _.neq('DELETED'),
    }).update({
      data: {
        ...data,
        updatedAt: db.serverDate(),
      },
    });
    const updated = getUpdateCount(result);
    if (updated === 0) {
      throw Object.assign(new Error(`job not found for ${operation}`), { code: 1004 });
    }
  } catch (err) {
    if (err.code === 1004) throw err;
    throw jobDbError(operation, err);
  }
}

async function verifyUploadTicket(uploadTicket, jobId, imageFileId, openId) {
  if (!uploadTicket) return null;

  let ticket;
  try {
    const res = await db.collection('uploadTickets').doc(String(uploadTicket)).get();
    ticket = res && res.data;
  } catch (err) {
    if (isMissingCollectionError(err)) {
      throw Object.assign(new Error('uploadTickets collection missing; run initDB'), { code: 3002 });
    }
    throw err;
  }

  if (!ticket || ticket.openId !== openId || ticket.jobId !== jobId) {
    throw Object.assign(new Error('Invalid upload ticket'), { code: 1005 });
  }

  const fileId = String(imageFileId || '');
  const cloudPath = String(ticket.cloudPath || '');
  if (!cloudPath || !fileId.includes(cloudPath)) {
    throw Object.assign(new Error('Uploaded file does not match ticket'), { code: 1005 });
  }

  return ticket;
}

function completedResponse(job, fallback) {
  return {
    jobId: job.jobId,
    resultFileId: job.resultFileId || '',
    originalFileId: job.originalFileId || fallback.imageFileId,
    styleId: job.styleId || fallback.styleId,
    status: job.status,
    duration: job.duration || 0,
    errorMessage: job.errorMessage || '',
    message: job.errorMessage || undefined,
  };
}

function processingResponse(job, fallback) {
  return {
    jobId: job.jobId,
    originalFileId: job.originalFileId || fallback.imageFileId,
    styleId: job.styleId || fallback.styleId,
    status: 'PROCESSING',
    duration: job.duration || 0,
  };
}

function blockedReuseResponse(job, status, message) {
  return {
    jobId: job.jobId,
    status,
    errorMessage: job.errorMessage || message,
    message,
    requireNewJobId: true,
  };
}

module.exports = async (params) => {
  const { styleId, imageFileId, openId, clientJobId, jobId: eventJobId, uploadTicket } = params;
  const style = prompts.getStyle(styleId);

  if (!openId) {
    throw Object.assign(new Error('Authentication required'), { code: 1003 });
  }

  if (!style || !style.isActive) {
    throw Object.assign(new Error('Style not found or inactive'), { code: 1002 });
  }

  const jobId = normalizeClientJobId(clientJobId || eventJobId)
    || `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const startTime = Date.now();
  const modelUsed = style.modelPrefer || 'gpt-image-2';
  const jobKey = buildJobKey(openId, jobId);
  const userKey = buildUserKey(openId);
  const existingJob = await getJobByOwner(jobId, openId);

  if (existingJob) {
    if (existingJob.isDeleted || existingJob.status === 'DELETED') {
      return blockedReuseResponse(existingJob, 'DELETED', 'Job was deleted; use a new jobId');
    }
    if (existingJob.status === 'SUCCESS') {
      return completedResponse(existingJob, { imageFileId, styleId });
    }
    if (existingJob.status === 'PROCESSING') {
      return processingResponse(existingJob, { imageFileId, styleId });
    }
    if (existingJob.status === 'FAILED') {
      return blockedReuseResponse(existingJob, 'FAILED', 'Job failed; use a new jobId to retry');
    }

    await updateJobByOwner(jobId, openId, {
      styleId,
      originalFileId: imageFileId,
      status: 'PROCESSING',
      errorMessage: '',
      modelUsed,
      finishedAt: null,
    }, 'mark existing job PROCESSING');
  } else {
    const created = await createProcessingJob({
      _id: jobKey,
      jobKey,
      jobId,
      openId,
      userKey,
      styleId,
      originalFileId: imageFileId,
      status: 'PROCESSING',
      modelUsed,
      retryCount: 0,
      isDeleted: false,
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
      finishedAt: null,
      duration: 0,
      errorMessage: '',
    });
    if (!created) {
      const racedJob = await getJobByOwner(jobId, openId);
      if (racedJob) {
        if (racedJob.status === 'SUCCESS') return completedResponse(racedJob, { imageFileId, styleId });
        if (racedJob.status === 'PROCESSING') return processingResponse(racedJob, { imageFileId, styleId });
        return blockedReuseResponse(racedJob, racedJob.status || 'FAILED', 'Job already exists; use a new jobId');
      }
      throw Object.assign(new Error('Job already exists but cannot be loaded'), { code: 3001 });
    }
  }

  await verifyUploadTicket(uploadTicket, jobId, imageFileId, openId);

  const passed = await checkImageContent(imageFileId);
  if (!passed) {
    await updateJobByOwner(jobId, openId, {
      status: 'FAILED',
      errorMessage: 'Image did not pass content review',
      duration: Date.now() - startTime,
      finishedAt: db.serverDate(),
    }, 'mark content review failure');
    throw Object.assign(new Error('Image did not pass content review'), { code: 2001 });
  }

  try {
    const originalBuffer = await getSourceImageBuffer(imageFileId);
    const originalFilename = `source${extFromFileId(imageFileId)}`;

    const aiResult = await modelRouter.call(style, {
      buffer: originalBuffer,
      filename: originalFilename,
      mimeType: guessMimeType(originalFilename),
    });

    const cloudPath = `outputs/${userKey}/${jobId}_result.png`;
    const uploadRes = await cloud.uploadFile({
      cloudPath,
      fileContent: aiResult.imageBuffer,
    });

    const duration = Date.now() - startTime;

    await updateJobByOwner(jobId, openId, {
      status: 'SUCCESS',
      resultFileId: uploadRes.fileID,
      duration,
      modelUsed: aiResult.model,
      finishedAt: db.serverDate(),
    }, 'mark job SUCCESS');

    return {
      jobId,
      resultFileId: uploadRes.fileID,
      originalFileId: imageFileId,
      styleId,
      status: 'SUCCESS',
      duration,
    };
  } catch (err) {
    await updateJobByOwner(jobId, openId, {
      status: 'FAILED',
      errorMessage: errorMessage(err) || 'Generate failed',
      duration: Date.now() - startTime,
      finishedAt: db.serverDate(),
    }, 'mark job FAILED');
    throw err;
  }
};
