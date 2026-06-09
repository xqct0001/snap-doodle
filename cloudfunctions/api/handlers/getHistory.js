const cloud = require('wx-server-sdk');
const { publicJob } = require('./jobResponse');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();

function isMissingCollectionError(err) {
  return Boolean(err && err.message && err.message.includes('database collection not exists'));
}

function isExpired(value) {
  if (!value) return false;
  const time = new Date(value).getTime();
  return Boolean(time && !Number.isNaN(time) && time <= Date.now());
}

module.exports = async (params) => {
  const { openId, pageSize = 20, cursor } = params;

  if (!openId) {
    return { items: [], nextCursor: null, hasMore: false, degraded: true, reason: 'openId unavailable' };
  }

  try {
    const _ = db.command;
    // Exclude soft-deleted records from all history responses.
    let query = db.collection('jobs')
      .where({ openId, isDeleted: _.neq(true) })
      .orderBy('createdAt', 'desc')
      .limit(pageSize + 1);

    if (cursor) {
      // Cursor lookup does NOT filter isDeleted — the document is only used as a
      // positional anchor for startAfter, not displayed in results.
      const cursorDoc = await db.collection('jobs').where({ jobId: cursor, openId }).get();
      if (cursorDoc.data.length) {
        query = query.startAfter(cursorDoc.data[0]);
      }
    }

    const res = await query.get();
    const hasMore = res.data.length > pageSize;
    const items = hasMore ? res.data.slice(0, pageSize) : res.data;
    const nextCursor = hasMore && items.length ? items[items.length - 1].jobId : null;

    const fileIds = [];
    items.forEach((item) => {
      if (item.resultFileId && !isExpired(item.resultExpireAt || item.assetsExpireAt)) fileIds.push(item.resultFileId);
      if (item.originalFileId && !isExpired(item.sourceExpireAt)) fileIds.push(item.originalFileId);
    });
    const thumbMap = {};

    if (fileIds.length) {
      try {
        const tmpRes = await cloud.getTempFileURL({ fileList: [...new Set(fileIds)] });
        tmpRes.fileList.forEach((file) => {
          if (file.fileID && file.tempFileURL && (!file.status || file.status === 0)) {
            thumbMap[file.fileID] = file.tempFileURL;
          }
        });
      } catch (_) {}
    }

    return {
      items: items.map((item) => {
        const job = publicJob(item);
        return {
          ...job,
          thumbUrl: job.resultFileId && !job.resultExpired ? (thumbMap[job.resultFileId] || '') : '',
          originalThumbUrl: job.originalFileId && !job.sourceExpired ? (thumbMap[job.originalFileId] || '') : '',
        };
      }),
      nextCursor,
      hasMore,
    };
  } catch (err) {
    if (isMissingCollectionError(err)) {
      return { items: [], nextCursor: null, hasMore: false };
    }
    return {
      items: [],
      nextCursor: null,
      hasMore: false,
      degraded: true,
      reason: err && err.message ? err.message : 'history unavailable',
    };
  }
};
