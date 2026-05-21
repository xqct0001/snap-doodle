const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

exports.main = async () => {
  const results = [];

  // 1. 创建 jobs 集合（通过插入一条临时文档，再删除）
  try {
    await db.collection('jobs').add({
      data: {
        jobId: '_init_placeholder',
        openId: '_system',
        styleId: '_system',
        originalFileId: '_system',
        status: '_system',
        modelUsed: '_system',
        retryCount: 0,
        createdAt: db.serverDate(),
        duration: 0,
      },
    });
    const tmp = await db.collection('jobs').where({ jobId: '_init_placeholder' }).get();
    if (tmp.data.length) {
      await db.collection('jobs').doc(tmp.data[0]._id).remove();
    }
    results.push({ collection: 'jobs', status: 'created' });
  } catch (e) {
    if (e.errCode === -502005) {
      // collection already exists
      results.push({ collection: 'jobs', status: 'exists' });
    } else {
      results.push({ collection: 'jobs', status: 'error', message: e.message });
    }
  }

  // 2. 创建索引
  try {
    await db.collection('jobs').createIndex({
      keys: { openId: 1, createdAt: -1 },
      name: 'idx_openid_created',
    });
    results.push({ index: 'idx_openid_created', status: 'created' });
  } catch (e) {
    if (e.errCode === -1 || (e.message && e.message.includes('already exists'))) {
      results.push({ index: 'idx_openid_created', status: 'exists' });
    } else {
      results.push({ index: 'idx_openid_created', status: 'error', message: e.message });
    }
  }

  try {
    await db.collection('jobs').createIndex({
      keys: { status: 1, createdAt: 1 },
      name: 'idx_status_created',
    });
    results.push({ index: 'idx_status_created', status: 'created' });
  } catch (e) {
    if (e.errCode === -1 || (e.message && e.message.includes('already exists'))) {
      results.push({ index: 'idx_status_created', status: 'exists' });
    } else {
      results.push({ index: 'idx_status_created', status: 'error', message: e.message });
    }
  }

  return { code: 0, data: { results } };
};
