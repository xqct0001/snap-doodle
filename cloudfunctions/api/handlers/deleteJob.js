const cloud = require('wx-server-sdk');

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
  try {
    const res = await db.collection('jobs').where({ jobId, openId }).limit(1).get();
    const job = res.data && res.data[0];
    if (!job) return deletedResponse(jobId, { notFound: true });
    if (job.isDeleted || job.status === 'DELETED') {
      return deletedResponse(jobId, { alreadyDeleted: true });
    }
    docId = job._id;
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

  return deletedResponse(jobId);
};
