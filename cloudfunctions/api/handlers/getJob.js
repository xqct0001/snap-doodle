const cloud = require('wx-server-sdk');
const { publicJob } = require('./jobResponse');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

function isMissingCollectionError(err) {
  return Boolean(err && err.message && err.message.includes('database collection not exists'));
}

function notFoundResponse(jobId) {
  return {
    jobId,
    status: 'NOT_FOUND',
    message: 'Job not found',
  };
}

function deletedResponse(job) {
  return {
    jobId: job.jobId,
    status: 'DELETED',
    message: 'Job was deleted',
    deletedAt: job.deletedAt || '',
  };
}

module.exports = async (params) => {
  const { jobId, openId } = params;

  if (!openId) {
    return { jobId, status: 'UNKNOWN', degraded: true, message: 'Authentication required' };
  }

  try {
    const res = await db.collection('jobs').where({ jobId, openId }).limit(1).get();
    const job = res.data && res.data[0];
    if (!job) return notFoundResponse(jobId);
    if (job.isDeleted || job.status === 'DELETED') return deletedResponse(job);
    return publicJob(job);
  } catch (err) {
    if (isMissingCollectionError(err)) return notFoundResponse(jobId);
    return {
      jobId,
      status: 'UNKNOWN',
      degraded: true,
      message: 'Job temporarily unavailable',
      reason: err && err.message ? err.message : 'job unavailable',
    };
  }
};
