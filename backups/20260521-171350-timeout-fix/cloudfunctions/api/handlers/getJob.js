const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

module.exports = async (params) => {
  const { jobId, openId } = params;

  if (!openId) {
    return { jobId, status: 'UNKNOWN', degraded: true, message: 'Authentication required' };
  }

  try {
    const res = await db.collection('jobs').where({ jobId, openId, isDeleted: _.neq(true) }).get();
    if (!res.data.length) {
      throw Object.assign(new Error('任务不存在'), { code: 1004 });
    }
    return res.data[0];
  } catch (err) {
    return {
      jobId,
      status: 'UNKNOWN',
      degraded: true,
      message: '任务记录暂不可用',
      reason: err && err.message ? err.message : 'job unavailable',
    };
  }
};
