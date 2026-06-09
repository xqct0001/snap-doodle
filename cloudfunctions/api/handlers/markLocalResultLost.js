const cloud = require('wx-server-sdk');
const { publicJob } = require('./jobResponse');
const { refundCredit, revertGenerateSuccess } = require('./userStore');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

const LOST_RESULT_MESSAGE = '生成已完成，但当前设备没有收到结果图，已自动退回额度，请重新生成。';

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

function getUpdatedCount(result) {
  if (!result) return 0;
  if (result.stats && typeof result.stats.updated === 'number') return result.stats.updated;
  if (typeof result.updated === 'number') return result.updated;
  if (typeof result.modified === 'number') return result.modified;
  return 0;
}

async function getJob(jobId, openId) {
  const res = await db.collection('jobs').where({ jobId, openId }).limit(1).get();
  return res.data && res.data[0] ? res.data[0] : null;
}

async function markFailed(job, openId, authContext) {
  const canRefund = job.creditCharged && !job.creditRefunded;
  if (canRefund) {
    await refundCredit(authContext || { openId }, job.jobId, 'local result was not delivered');
  }
  if (job.status === 'SUCCESS') {
    await revertGenerateSuccess(authContext || { openId });
  }

  await db.collection('jobs').where({ jobId: job.jobId, openId }).update({
    data: {
      status: 'FAILED',
      errorMessage: LOST_RESULT_MESSAGE,
      localResultLost: true,
      creditRefunded: canRefund ? true : !!job.creditRefunded,
      refundedAt: canRefund ? db.serverDate() : (job.refundedAt || ''),
      updatedAt: db.serverDate(),
      finishedAt: job.finishedAt || db.serverDate(),
    },
  });

  return getJob(job.jobId, openId);
}

module.exports = async (params) => {
  const { jobId, openId, authContext } = params;

  if (!openId) {
    return { jobId, status: 'UNKNOWN', degraded: true, message: 'Authentication required' };
  }

  try {
    const job = await getJob(jobId, openId);
    if (!job) return notFoundResponse(jobId);
    if (job.isDeleted || job.status === 'DELETED') return deletedResponse(job);

    const isLocalOnlySuccess = job.status === 'SUCCESS'
      && job.resultStorage === 'LOCAL_ONLY'
      && !job.resultFileId;
    const isAlreadyLost = job.status === 'FAILED' && job.localResultLost;

    if (isLocalOnlySuccess) {
      const nextJob = await markFailed(job, openId, authContext);
      return {
        ...publicJob(nextJob),
        creditsRefunded: !!job.creditCharged && !job.creditRefunded,
      };
    }

    if (isAlreadyLost) {
      return {
        ...publicJob(job),
        creditsRefunded: false,
      };
    }

    return {
      ...publicJob(job),
      creditsRefunded: false,
    };
  } catch (err) {
    if (isMissingCollectionError(err)) return notFoundResponse(jobId);
    throw err;
  }
};

module.exports.LOST_RESULT_MESSAGE = LOST_RESULT_MESSAGE;
