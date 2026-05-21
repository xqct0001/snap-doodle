function publicJob(job) {
  if (!job) return null;
  return {
    jobId: job.jobId || '',
    resultFileId: job.resultFileId || '',
    originalFileId: job.originalFileId || '',
    styleId: job.styleId || '',
    status: job.status || '',
    modelUsed: job.modelUsed || '',
    retryCount: job.retryCount || 0,
    isDeleted: !!job.isDeleted,
    createdAt: job.createdAt || '',
    updatedAt: job.updatedAt || '',
    finishedAt: job.finishedAt || '',
    deletedAt: job.deletedAt || '',
    duration: job.duration || 0,
    errorMessage: job.errorMessage || '',
  };
}

module.exports = { publicJob };
