function isExpired(value) {
  if (!value) return false;
  const time = new Date(value).getTime();
  return Boolean(time && !Number.isNaN(time) && time <= Date.now());
}

function publicJob(job) {
  if (!job) return null;
  const sourceExpired = isExpired(job.sourceExpireAt);
  const resultExpired = isExpired(job.resultExpireAt || job.assetsExpireAt);
  const assetsExpired = !!job.assetsExpired || resultExpired;
  return {
    jobId: job.jobId || '',
    resultFileId: job.resultFileId || '',
    originalFileId: job.originalFileId || '',
    styleId: job.styleId || '',
    styleName: job.styleName || '',
    prompt: job.prompt || '',
    aspectRatio: job.aspectRatio || 'auto',
    imageControl: job.imageControl || '',
    quality: job.quality || 'auto',
    background: job.background || 'auto',
    imageDetail: job.imageDetail || 'high',
    status: job.status || '',
    resultStorage: job.resultStorage || '',
    modelUsed: job.modelUsed || '',
    retryCount: job.retryCount || 0,
    isDeleted: !!job.isDeleted,
    createdAt: job.createdAt || '',
    updatedAt: job.updatedAt || '',
    finishedAt: job.finishedAt || '',
    deletedAt: job.deletedAt || '',
    assetsExpireAt: job.assetsExpireAt || '',
    sourceExpireAt: job.sourceExpireAt || '',
    resultExpireAt: job.resultExpireAt || '',
    assetsExpired,
    sourceExpired,
    resultExpired,
    duration: job.duration || 0,
    errorMessage: job.errorMessage || '',
  };
}

module.exports = { publicJob };
