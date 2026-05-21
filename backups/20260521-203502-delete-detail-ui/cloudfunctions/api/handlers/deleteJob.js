const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

function isMissingCollectionError(err) {
  return Boolean(err && err.message && err.message.includes('database collection not exists'));
}

module.exports = async (params) => {
  const { jobId, openId } = params;

  if (!openId) {
    throw Object.assign(new Error('Authentication required'), { code: 1003 });
  }

  // Fetch the record first to verify ownership before touching anything.
  let docId;
  try {
    const res = await db.collection('jobs').where({ jobId, openId }).get();
    if (!res.data.length) {
      throw Object.assign(new Error('Job not found or not authorized'), { code: 1004 });
    }
    // Honour existing soft-deletes gracefully — treat as success so the client
    // can still clean up its local state without an error.
    if (res.data[0].isDeleted) {
      return { jobId };
    }
    docId = res.data[0]._id;
  } catch (err) {
    if (err.code) throw err;
    if (isMissingCollectionError(err)) {
      throw Object.assign(new Error('Job not found'), { code: 1004 });
    }
    throw err;
  }

  // Soft delete: preserve the record for audit/billing purposes.
  await db.collection('jobs').doc(docId).update({
    data: {
      isDeleted: true,
      status: 'DELETED',
      deletedAt: db.serverDate(),
      updatedAt: db.serverDate(),
      finishedAt: db.serverDate(),
    },
  });

  return { jobId };
};
