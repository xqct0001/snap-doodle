const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;
const $ = db.command.aggregate;

const JOBS_COLLECTION = 'jobs';
const STYLE_STATS_COLLECTION = 'styleUsageStats';
const STYLE_STATS_META_ID = '_meta';
const REFRESH_INTERVAL_MS = 30 * 60 * 1000;

function errorMessage(err) {
  return err && err.message ? err.message : String(err || 'unknown error');
}

function messageIncludes(err, parts) {
  const message = errorMessage(err).toLowerCase();
  return parts.some((part) => message.includes(part));
}

function isMissingCollectionError(err) {
  return messageIncludes(err, ['database collection not exists', 'collection not exists', 'collection not exist', 'collection does not exist']);
}

function isMissingDocError(err) {
  return messageIncludes(err, ['document not exists', 'document not exist', 'not found']);
}

function isDuplicateDocError(err) {
  return messageIncludes(err, ['duplicate', 'already exists', 'already exist', 'e11000']);
}

function normalizeStyleIds(styleIds) {
  return [...new Set((styleIds || []).map((styleId) => String(styleId || '').trim()).filter(Boolean))];
}

function getDateValue(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value.toDate === 'function') return value.toDate();
  if (value.$date) {
    const date = new Date(value.$date);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

function shouldRefresh(meta) {
  const last = getDateValue(meta && meta.lastAggregatedAt);
  if (!last) return true;
  return Date.now() - last.getTime() >= REFRESH_INTERVAL_MS;
}

function statsMapFromRows(rows) {
  return (rows || []).reduce((acc, row) => {
    const styleId = String(row.styleId || row._id || '').trim();
    if (!styleId || styleId === STYLE_STATS_META_ID) return acc;
    acc[styleId] = Math.max(0, Number(row.generateCount || 0));
    return acc;
  }, {});
}

async function readMeta() {
  try {
    const res = await db.collection(STYLE_STATS_COLLECTION).doc(STYLE_STATS_META_ID).get();
    return res && res.data ? res.data : null;
  } catch (err) {
    if (isMissingCollectionError(err) || isMissingDocError(err)) return null;
    throw err;
  }
}

async function readCachedStats(styleIds) {
  const ids = normalizeStyleIds(styleIds);
  if (!ids.length) return {};

  try {
    const res = await db.collection(STYLE_STATS_COLLECTION)
      .where({ kind: 'style', styleId: _.in(ids) })
      .limit(Math.max(ids.length, 1))
      .get();
    return statsMapFromRows(res && res.data);
  } catch (err) {
    if (isMissingCollectionError(err)) return {};
    throw err;
  }
}

async function setDoc(docId, data) {
  try {
    await db.collection(STYLE_STATS_COLLECTION).doc(docId).set({ data });
  } catch (err) {
    if (isMissingCollectionError(err)) throw err;
    if (!isMissingDocError(err)) throw err;
    await db.collection(STYLE_STATS_COLLECTION).add({ data: { _id: docId, ...data } });
  }
}

async function refreshStatsFromJobs(styleIds) {
  const ids = normalizeStyleIds(styleIds);
  if (!ids.length) return {};

  const aggregateRes = await db.collection(JOBS_COLLECTION)
    .aggregate()
    .match({
      status: 'SUCCESS',
      styleId: _.in(ids),
    })
    .group({
      _id: '$styleId',
      generateCount: $.sum(1),
    })
    .end();

  const stats = statsMapFromRows(aggregateRes && aggregateRes.list);
  await Promise.all(ids.map((styleId) => setDoc(styleId, {
    kind: 'style',
    styleId,
    generateCount: stats[styleId] || 0,
    updatedAt: db.serverDate(),
  })));
  await setDoc(STYLE_STATS_META_ID, {
    kind: 'meta',
    lastAggregatedAt: db.serverDate(),
    intervalMinutes: REFRESH_INTERVAL_MS / 60000,
    updatedAt: db.serverDate(),
  });
  return stats;
}

async function getStyleUsageStats(styleIds) {
  const ids = normalizeStyleIds(styleIds);
  if (!ids.length) return {};

  let cached = {};
  try {
    cached = await readCachedStats(ids);
    const meta = await readMeta();
    if (!shouldRefresh(meta)) return cached;
  } catch (err) {
    console.warn('[styleStats] read cached stats failed:', errorMessage(err));
    return cached;
  }

  try {
    return await refreshStatsFromJobs(ids);
  } catch (err) {
    console.warn('[styleStats] refresh stats failed:', errorMessage(err));
    return cached;
  }
}

async function addInitialStyleStat(styleId) {
  await db.collection(STYLE_STATS_COLLECTION).add({
    data: {
      _id: styleId,
      kind: 'style',
      styleId,
      generateCount: 1,
      updatedAt: db.serverDate(),
    },
  });
}

async function recordStyleUsage(styleId) {
  const normalized = String(styleId || '').trim();
  if (!normalized) return;

  try {
    await db.collection(STYLE_STATS_COLLECTION).doc(normalized).update({
      data: {
        kind: 'style',
        styleId: normalized,
        generateCount: _.inc(1),
        updatedAt: db.serverDate(),
      },
    });
  } catch (err) {
    if (isMissingCollectionError(err)) return;
    if (!isMissingDocError(err)) {
      console.warn('[styleStats] record style usage failed:', errorMessage(err));
      return;
    }
    try {
      await addInitialStyleStat(normalized);
    } catch (addErr) {
      if (isDuplicateDocError(addErr)) {
        try {
          await recordStyleUsage(normalized);
        } catch (_) {}
        return;
      }
      if (!isMissingCollectionError(addErr)) {
        console.warn('[styleStats] create style usage stat failed:', errorMessage(addErr));
      }
    }
  }
}

module.exports = {
  getStyleUsageStats,
  recordStyleUsage,
};
