const cloud = require('wx-server-sdk');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const prompts = require('../prompts');
const modelRouter = require('../modelRouter');
const { getPublishedStyle, styleDisplayName } = require('./styleAdminStore');
const modelProviderStore = require('./modelProviderStore');
const { buildUserKey } = require('./userIdentity');
const {
  consumeCredit,
  refundCredit,
  markGenerateSuccess,
  revertGenerateSuccess,
} = require('./userStore');
const {
  createExpireAt,
  registerMediaFile,
} = require('./mediaStore');
const { recordStyleUsage } = require('./styleStats');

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

function normalizePrompt(value) {
  return String(value || '').trim().slice(0, 2000);
}

function normalizeModelId(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,95}$/.test(raw)) return '';
  return raw;
}

function normalizeAspectRatio(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (['1:1', '3:4', '4:5', '9:16', '16:9', '4:3', '5:4'].includes(raw)) return raw;
  return 'auto';
}

function normalizeImageControl(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (['strict', 'balanced', 'loose'].includes(raw)) return raw;
  return 'balanced';
}

function normalizeQuality(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (['auto', 'high', 'medium', 'low'].includes(raw)) return raw;
  return 'auto';
}

function normalizeBackground() {
  return 'auto';
}

function normalizeImageDetail(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (['auto', 'high', 'low'].includes(raw)) return raw;
  return 'high';
}

function buildFreeTextStyle() {
  return {
    styleId: '',
    name: { zh: '自由文生图', en: 'Free Text Image' },
    categoryId: 'text',
    isActive: true,
    freeTextOnly: true,
    allowText: true,
    preserveIdentity: false,
    params: { size: 'auto', quality: 'high' },
    prompt: { summary: '', version: '1.0.0' },
    display: { promptSummary: '' },
    promptTemplate: {
      system: 'You are an image generation director. Create a new image from the user request only.',
      user: 'No preset style is selected. Use the user request as the only content and visual direction. Do not import inspiration cards, doodle effects, stickers, magazine layouts, example subjects, templates, watermarks, logos, or brand marks unless the user explicitly asks for them.',
      negativeHints: ['watermark', 'signature', 'logo', 'brand logo', 'random text', 'gibberish text', 'low quality', 'AI artifacts'],
    },
  };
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
    try {
      const direct = await db.collection('jobs').doc(buildJobKey(openId, jobId)).get();
      if (direct && direct.data && direct.data.openId === openId && direct.data.jobId === jobId) {
        return direct.data;
      }
    } catch (_) {}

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
    const jobKey = buildJobKey(openId, jobId);
    try {
      const direct = await db.collection('jobs').doc(jobKey).get();
      const job = direct && direct.data;
      if (job && job.openId === openId && job.jobId === jobId && !job.isDeleted && job.status !== 'DELETED') {
        const result = await db.collection('jobs').doc(jobKey).update({
          data: {
            ...data,
            updatedAt: db.serverDate(),
          },
        });
        const updated = getUpdateCount(result);
        if (updated !== 0) return;
      }
    } catch (_) {}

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
  if (!uploadTicket) {
    throw Object.assign(new Error('Invalid upload ticket'), { code: 1005 });
  }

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

  if (ticket.status !== 'PENDING') {
    throw Object.assign(new Error('Invalid upload ticket'), { code: 1005 });
  }

  if (ticket.expireAt && new Date(ticket.expireAt).getTime() < Date.now()) {
    throw Object.assign(new Error('Upload ticket expired'), { code: 1005 });
  }

  const fileId = String(imageFileId || '');
  const cloudPath = String(ticket.cloudPath || '');
  if (!cloudPath || !fileId.includes(cloudPath)) {
    throw Object.assign(new Error('Uploaded file does not match ticket'), { code: 1005 });
  }

  return ticket;
}

async function markUploadTicketConsumed(uploadTicket, jobId, openId) {
  if (!uploadTicket) return;
  try {
    const result = await db.collection('uploadTickets').where({
      uploadTicket: String(uploadTicket),
      jobId,
      openId,
      status: 'PENDING',
    }).update({
      data: {
        status: 'CONSUMED',
        consumedAt: db.serverDate(),
        updatedAt: db.serverDate(),
      },
    });
    if (getUpdateCount(result) === 0) {
      throw Object.assign(new Error('Invalid upload ticket'), { code: 1005 });
    }
  } catch (err) {
    if (err && err.code === 1005) throw err;
    throw err;
  }
}

function completedResponse(job, fallback) {
  return {
    jobId: job.jobId,
    resultFileId: job.resultFileId || '',
    originalFileId: job.originalFileId || fallback.imageFileId,
    styleId: job.styleId || fallback.styleId,
    styleName: job.styleName || fallback.styleName || '',
    aspectRatio: job.aspectRatio || fallback.aspectRatio || 'auto',
    imageControl: job.imageControl || fallback.imageControl || '',
    quality: job.quality || fallback.quality || 'auto',
    background: job.background || fallback.background || 'auto',
    imageDetail: job.imageDetail || fallback.imageDetail || 'high',
    status: job.status,
    duration: job.duration || 0,
    errorMessage: job.errorMessage || '',
    assetsExpireAt: job.assetsExpireAt || '',
    sourceExpireAt: job.sourceExpireAt || '',
    resultExpireAt: job.resultExpireAt || '',
    assetsExpired: !!job.assetsExpired,
    message: job.errorMessage || undefined,
  };
}

function processingResponse(job, fallback) {
  return {
    jobId: job.jobId,
    originalFileId: job.originalFileId || fallback.imageFileId,
    styleId: job.styleId || fallback.styleId,
    styleName: job.styleName || fallback.styleName || '',
    aspectRatio: job.aspectRatio || fallback.aspectRatio || 'auto',
    imageControl: job.imageControl || fallback.imageControl || '',
    quality: job.quality || fallback.quality || 'auto',
    background: job.background || fallback.background || 'auto',
    imageDetail: job.imageDetail || fallback.imageDetail || 'high',
    status: 'PROCESSING',
    duration: job.duration || 0,
    assetsExpireAt: job.assetsExpireAt || '',
    sourceExpireAt: job.sourceExpireAt || '',
    resultExpireAt: job.resultExpireAt || '',
    assetsExpired: !!job.assetsExpired,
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

function imageBufferPayload(buffer, mimeType) {
  const type = mimeType || 'image/png';
  const ext = resultExtFromMime(type);
  return {
    resultImageBase64: buffer.toString('base64'),
    resultMimeType: type,
    resultExt: ext,
  };
}

function resultExtFromMime(mimeType) {
  const type = String(mimeType || 'image/png').toLowerCase();
  if (type.includes('jpeg') || type.includes('jpg')) return '.jpg';
  if (type.includes('webp')) return '.webp';
  return '.png';
}

async function uploadResultImage(jobId, userKey, buffer, mimeType) {
  const ext = resultExtFromMime(mimeType);
  const cloudPath = `results/${userKey}/${jobId}_result${ext}`;
  const uploaded = await cloud.uploadFile({
    cloudPath,
    fileContent: buffer,
  });
  return {
    resultFileId: uploaded && uploaded.fileID ? uploaded.fileID : '',
    resultCloudPath: cloudPath,
  };
}

async function markLocalResultLost(job, openId, authContext) {
  if (!job || job.status !== 'SUCCESS' || job.resultStorage !== 'LOCAL_ONLY' || job.resultFileId) return null;

  if (job.creditCharged && !job.creditRefunded) {
    await refundCredit(authContext || { openId }, job.jobId, 'local result was not delivered');
  }
  await revertGenerateSuccess(authContext || { openId });
  await updateJobByOwner(job.jobId, openId, {
    status: 'FAILED',
    errorMessage: '生成已完成，但当前设备没有收到结果图，已自动退回额度，请重新生成。',
    localResultLost: true,
    creditRefunded: job.creditCharged && !job.creditRefunded,
    refundedAt: job.creditCharged && !job.creditRefunded ? db.serverDate() : (job.refundedAt || ''),
  }, 'mark local-only result lost');
  return getJobByOwner(job.jobId, openId);
}

module.exports = async (params) => {
  const { styleId: rawStyleId, imageFileId = '', openId, authContext, clientJobId, jobId: eventJobId, uploadTicket } = params;
  const styleId = String(rawStyleId || '').trim();
  const prompt = normalizePrompt(params.prompt);
  const selectedModelId = normalizeModelId(params.modelId);
  const aspectRatio = normalizeAspectRatio(params.aspectRatio);
  const imageControl = imageFileId ? normalizeImageControl(params.imageControl) : '';
  const quality = normalizeQuality(params.quality);
  let background = normalizeBackground(params.background);
  const imageDetail = normalizeImageDetail(params.imageDetail);
  const freeTextOnly = !imageFileId && !styleId && !!prompt;
  const style = styleId
    ? (await getPublishedStyle(styleId) || prompts.getStyle(styleId))
    : (freeTextOnly ? buildFreeTextStyle() : null);
  const styleName = styleDisplayName(style);

  if (!openId) {
    throw Object.assign(new Error('Authentication required'), { code: 1003 });
  }

  if (!prompt && !imageFileId) {
    throw Object.assign(new Error('请输入创作描述'), { code: 1001 });
  }

  if (!style || !style.isActive) {
    throw Object.assign(new Error('Style not found or inactive'), { code: 1002 });
  }

  let runtimeProvider = null;
  try {
    runtimeProvider = await modelProviderStore.resolveActiveImageProvider();
  } catch (err) {
    console.warn('[generate] resolve active model provider failed:', errorMessage(err));
  }

  const jobId = normalizeClientJobId(clientJobId || eventJobId)
    || `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const startTime = Date.now();
  const modelUsed = selectedModelId
    || (runtimeProvider && runtimeProvider.defaultImageModel)
    || process.env.CODEX_IMAGE_MODEL
    || process.env.OPENAI_GENERATION_IMAGE_MODEL
    || process.env.OPENAI_IMAGE_MODEL
    || 'cx/gpt-5.5-image';
  background = modelRouter.resolveBackgroundForModel(background, modelUsed);
  const modelProviderId = runtimeProvider && runtimeProvider.providerId ? runtimeProvider.providerId : '';
  const jobKey = buildJobKey(openId, jobId);
  const userKey = buildUserKey(openId);
  const existingJob = await getJobByOwner(jobId, openId);
  let charged = false;
  let sourceExpireAt = '';

  if (existingJob) {
    if (existingJob.isDeleted || existingJob.status === 'DELETED') {
      return blockedReuseResponse(existingJob, 'DELETED', 'Job was deleted; use a new jobId');
    }
    if (existingJob.status === 'SUCCESS') {
      const lostJob = await markLocalResultLost(existingJob, openId, authContext);
      if (lostJob) {
        return completedResponse(lostJob, { imageFileId, styleId, styleName, aspectRatio, imageControl, quality, background, imageDetail });
      }
      return completedResponse(existingJob, { imageFileId, styleId, styleName, aspectRatio, imageControl, quality, background, imageDetail });
    }
    if (existingJob.status === 'PROCESSING') {
      return processingResponse(existingJob, { imageFileId, styleId, styleName, aspectRatio, imageControl, quality, background, imageDetail });
    }
    if (existingJob.status === 'FAILED') {
      return blockedReuseResponse(existingJob, 'FAILED', 'Job failed; use a new jobId to retry');
    }

    await updateJobByOwner(jobId, openId, {
      styleId,
      styleName,
      originalFileId: imageFileId,
      status: 'PROCESSING',
      errorMessage: '',
      modelUsed,
      modelProviderId,
      prompt,
      aspectRatio,
      imageControl,
      quality,
      background,
      imageDetail,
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
      styleName,
      originalFileId: imageFileId,
      prompt,
      aspectRatio,
      imageControl,
      quality,
      background,
      imageDetail,
      status: 'PROCESSING',
      modelUsed,
      modelProviderId,
      retryCount: 0,
      isDeleted: false,
      creditCost: 1,
      creditCharged: false,
      creditRefunded: false,
      resultStorage: 'LOCAL_ONLY',
      assetsExpireAt: '',
      sourceExpireAt: '',
      resultExpireAt: '',
      assetsExpired: false,
      createdAt: db.serverDate(),
      updatedAt: db.serverDate(),
      finishedAt: null,
      duration: 0,
      errorMessage: '',
    });
    if (!created) {
      const racedJob = await getJobByOwner(jobId, openId);
      if (racedJob) {
        if (racedJob.status === 'SUCCESS') return completedResponse(racedJob, { imageFileId, styleId, styleName, aspectRatio, imageControl, quality, background, imageDetail });
        if (racedJob.status === 'PROCESSING') return processingResponse(racedJob, { imageFileId, styleId, styleName, aspectRatio, imageControl, quality, background, imageDetail });
        return blockedReuseResponse(racedJob, racedJob.status || 'FAILED', 'Job already exists; use a new jobId');
      }
      throw Object.assign(new Error('Job already exists but cannot be loaded'), { code: 3001 });
    }
  }

  try {
    const ticket = imageFileId
      ? await verifyUploadTicket(uploadTicket, jobId, imageFileId, openId)
      : null;
    if (ticket) {
      sourceExpireAt = createExpireAt();
      await markUploadTicketConsumed(uploadTicket, jobId, openId);
      await registerMediaFile({
        fileId: imageFileId,
        cloudPath: ticket.cloudPath || '',
        jobId,
        openId,
        userKey,
        kind: 'source',
        expireAt: sourceExpireAt,
        source: 'user-upload',
      });
      await updateJobByOwner(jobId, openId, {
        originalFileId: imageFileId,
        sourceExpireAt,
        assetsExpireAt: sourceExpireAt,
        resultStorage: 'CLOUD_48H',
        assetsExpired: false,
      }, 'attach source media');
    }
    await consumeCredit(authContext || { openId }, jobId);
    charged = true;
    await updateJobByOwner(jobId, openId, {
      creditCost: 1,
      creditCharged: true,
      creditRefunded: false,
      chargedAt: db.serverDate(),
    }, 'mark credit charged');

    const passed = imageFileId ? await checkImageContent(imageFileId) : true;
    if (!passed) {
      throw Object.assign(new Error('Image did not pass content review'), { code: 2001 });
    }
  } catch (err) {
    if (charged) {
      try {
        await refundCredit(authContext || { openId }, jobId, errorMessage(err) || 'generate preflight failed');
        charged = false;
        await updateJobByOwner(jobId, openId, {
          creditRefunded: true,
          refundedAt: db.serverDate(),
        }, 'mark preflight refund');
      } catch (refundErr) {
        console.warn('[generate] preflight refund failed:', errorMessage(refundErr));
      }
    }
    await updateJobByOwner(jobId, openId, {
      status: 'FAILED',
      errorMessage: errorMessage(err) || 'Generate failed',
      duration: Date.now() - startTime,
      finishedAt: db.serverDate(),
    }, 'mark preflight failure');
    throw err;
  }

  try {
    let inputImage = null;
    if (imageFileId) {
      const originalBuffer = await getSourceImageBuffer(imageFileId);
      const originalFilename = `source${extFromFileId(imageFileId)}`;
      inputImage = {
        buffer: originalBuffer,
        filename: originalFilename,
        mimeType: guessMimeType(originalFilename),
      };
    }

    const aiResult = await modelRouter.call(style, inputImage, {
      prompt,
      modelId: selectedModelId,
      aspectRatio,
      imageControl,
      quality,
      background,
      imageDetail,
    });
    const resultMimeType = aiResult.mimeType || 'image/png';
    const resultUpload = await uploadResultImage(jobId, userKey, aiResult.imageBuffer, resultMimeType);
    if (!resultUpload.resultFileId) {
      throw new Error('Generated image upload failed');
    }
    const resultExpireAt = createExpireAt();
    await registerMediaFile({
      fileId: resultUpload.resultFileId,
      cloudPath: resultUpload.resultCloudPath,
      jobId,
      openId,
      userKey,
      kind: 'result',
      mimeType: resultMimeType,
      size: aiResult.imageBuffer.length,
      expireAt: resultExpireAt,
      source: 'image-generation',
    });

    const duration = Date.now() - startTime;

    await updateJobByOwner(jobId, openId, {
      status: 'SUCCESS',
      resultFileId: resultUpload.resultFileId,
      originalFileId: imageFileId || '',
      styleName,
      resultStorage: 'CLOUD_48H',
      resultCloudPath: resultUpload.resultCloudPath,
      sourceExpireAt: sourceExpireAt || '',
      resultExpireAt,
      assetsExpireAt: resultExpireAt,
      assetsExpired: false,
      duration,
      modelUsed: aiResult.model,
      modelProviderId: aiResult.providerId || modelProviderId,
      prompt,
      aspectRatio,
      imageControl,
      quality,
      background,
      imageDetail,
      finishedAt: db.serverDate(),
    }, 'mark job SUCCESS');
    const user = await markGenerateSuccess(authContext || { openId });
    await recordStyleUsage(styleId);

    return {
      jobId,
      resultFileId: resultUpload.resultFileId,
      originalFileId: imageFileId || '',
      styleId,
      styleName,
      aspectRatio,
      imageControl,
      quality,
      background,
      imageDetail,
      status: 'SUCCESS',
      duration,
      assetsExpireAt: resultExpireAt,
      sourceExpireAt: sourceExpireAt || '',
      resultExpireAt,
      assetsExpired: false,
      creditsBalance: user ? Number(user.creditsBalance || 0) : undefined,
      ...imageBufferPayload(aiResult.imageBuffer, resultMimeType),
    };
  } catch (err) {
    if (charged) {
      try {
        await refundCredit(authContext || { openId }, jobId, errorMessage(err) || 'generate failed');
        charged = false;
        await updateJobByOwner(jobId, openId, {
          creditRefunded: true,
          refundedAt: db.serverDate(),
        }, 'mark generate refund');
      } catch (refundErr) {
        console.warn('[generate] refund failed:', errorMessage(refundErr));
      }
    }
    await updateJobByOwner(jobId, openId, {
      status: 'FAILED',
      errorMessage: errorMessage(err) || 'Generate failed',
      duration: Date.now() - startTime,
      finishedAt: db.serverDate(),
    }, 'mark job FAILED');
    throw err;
  }
};
