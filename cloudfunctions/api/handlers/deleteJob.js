const cloud = require('wx-server-sdk');
const { deleteJobMedia } = require('./mediaStore');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

function isMissingCollectionError(err) {
  return Boolean(err && err.message && err.message.includes('database collection not exists'));
}

function deletedResponse(jobId, extra = {}) {
  return { jobId, status: 'DELETED', ...extra };
}

module.exports = async (params) => {
  const { jobId, openId } = params;

  if (!openId) {
    throw Object.assign(new Error('Authentication required'), { code: 1003 });
  }

  let docId;
  let fallbackFileIds = [];
  try {
    const res = await db.collection('jobs').where({ jobId, openId }).limit(1).get();
    const job = res.data && res.data[0];
    if (!job) return deletedResponse(jobId, { notFound: true });
    if (job.isDeleted || job.status === 'DELETED') {
      return deletedResponse(jobId, { alreadyDeleted: true });
    }
    docId = job._id;
    fallbackFileIds = [job.resultFileId, job.originalFileId].filter((fileId) => String(fileId || '').startsWith('cloud://'));
  } catch (err) {
    if (isMissingCollectionError(err)) {
      return deletedResponse(jobId, { notFound: true });
    }
    throw err;
  }

  await db.collection('jobs').doc(docId).update({
    data: {
      isDeleted: true,
      status: 'DELETED',
      deletedAt: db.serverDate(),
      updatedAt: db.serverDate(),
      finishedAt: db.serverDate(),
    },
  });

  const mediaDelete = await deleteJobMedia(jobId, openId, 'job deleted');
  if ((!mediaDelete || !mediaDelete.deleted) && fallbackFileIds.length) {
    try {
      await cloud.deleteFile({ fileList: [...new Set(fallbackFileIds)] });
    } catch (err) {
      console.warn('[deleteJob] fallback delete file failed:', err && err.message ? err.message : err);
    }
  }

  return deletedResponse(jobId);
};
