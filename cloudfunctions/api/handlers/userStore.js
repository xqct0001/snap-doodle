const cloud = require('wx-server-sdk');
const { buildUserKey } = require('./userIdentity');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = cloud.database();
const _ = db.command;

const DEFAULT_CREDITS = 5;
const MAX_CREDITS = 30;
const CREDIT_REGEN_INTERVAL_MS = 30 * 60 * 1000;

function errorMessage(err) {
  return err && err.message ? err.message : String(err || 'unknown error');
}

function messageIncludes(err, parts) {
  const message = errorMessage(err).toLowerCase();
  return parts.some((part) => message.includes(part));
}

function isMissingDocError(err) {
  return messageIncludes(err, ['does not exist', 'document not exists', 'document not exist']);
}

function isMissingCollectionError(err) {
  return messageIncludes(err, ['database collection not exists', 'collection not exists', 'collection not exist', 'collection does not exist']);
}

function normalizeProfile(profile = {}) {
  const avatarUrl = String(profile.avatarUrl || '').trim();
  return {
    nickName: String(profile.nickName || '').trim().slice(0, 60),
    avatarUrl: avatarUrl.startsWith('cloud://') || avatarUrl.startsWith('https://')
      ? avatarUrl.slice(0, 500)
      : '',
  };
}

function normalizeProfilePatch(profile = {}) {
  const next = {};
  if (Object.prototype.hasOwnProperty.call(profile, 'nickName')) {
    next.nickName = String(profile.nickName || '').trim().slice(0, 60);
  }
  if (Object.prototype.hasOwnProperty.call(profile, 'avatarUrl')) {
    const avatarUrl = String(profile.avatarUrl || '').trim();
    next.avatarUrl = avatarUrl.startsWith('cloud://') || avatarUrl.startsWith('https://')
      ? avatarUrl.slice(0, 500)
      : '';
  }
  return next;
}

function publicUserDoc(user) {
  if (!user) {
    return {
      userKey: '',
      profile: normalizeProfile({}),
      creditsBalance: 0,
      creditsGranted: 0,
      creditsUsed: 0,
      totalJobs: 0,
      successJobs: 0,
      createdAt: '',
      updatedAt: '',
      lastLoginAt: '',
    };
  }
  return {
    userKey: user.userKey || '',
    profile: normalizeProfile(user.profile || {}),
    creditsBalance: Number(user.creditsBalance || 0),
    creditsGranted: Number(user.creditsGranted || 0),
    creditsUsed: Number(user.creditsUsed || 0),
    creditsMax: MAX_CREDITS,
    creditRegenIntervalMinutes: Math.floor(CREDIT_REGEN_INTERVAL_MS / 60000),
    nextCreditAt: user.nextCreditAt || '',
    totalJobs: Number(user.totalJobs || 0),
    successJobs: Number(user.successJobs || 0),
    createdAt: user.createdAt || '',
    updatedAt: user.updatedAt || '',
    lastLoginAt: user.lastLoginAt || '',
  };
}

function buildBaseUser(authContext, profile, now) {
  const userKey = buildUserKey(authContext.openId);
  return {
    userKey,
    openId: authContext.openId,
    appId: authContext.appId || '',
    unionId: authContext.unionId || '',
    profile: normalizeProfile(profile),
    creditsBalance: DEFAULT_CREDITS,
    creditsGranted: DEFAULT_CREDITS,
    creditsUsed: 0,
    creditsMax: MAX_CREDITS,
    creditRegenIntervalMinutes: Math.floor(CREDIT_REGEN_INTERVAL_MS / 60000),
    lastCreditRegenAt: now,
    nextCreditAt: new Date(Date.now() + CREDIT_REGEN_INTERVAL_MS),
    totalJobs: 0,
    successJobs: 0,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };
}

function toMillis(value) {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const time = new Date(value).getTime();
    return Number.isFinite(time) ? time : 0;
  }
  if (value.$date) {
    const time = new Date(value.$date).getTime();
    return Number.isFinite(time) ? time : 0;
  }
  if (typeof value.toDate === 'function') {
    const date = value.toDate();
    return date && Number.isFinite(date.getTime()) ? date.getTime() : 0;
  }
  return 0;
}

function addMs(ms, delta) {
  return new Date(ms + delta);
}

function computeCreditRegen(user, nowMs = Date.now()) {
  const currentBalance = Math.max(0, Number(user && user.creditsBalance !== undefined ? user.creditsBalance : DEFAULT_CREDITS));
  const cappedBalance = Math.min(MAX_CREDITS, currentBalance);
  const lastMs = toMillis(user && user.lastCreditRegenAt)
    || toMillis(user && user.updatedAt)
    || nowMs;

  if (cappedBalance >= MAX_CREDITS) {
    return {
      shouldUpdate: currentBalance !== MAX_CREDITS || !(user && user.lastCreditRegenAt) || !(user && user.nextCreditAt),
      granted: 0,
      balance: MAX_CREDITS,
      lastCreditRegenAt: new Date(nowMs),
      nextCreditAt: '',
    };
  }

  const elapsed = Math.max(0, nowMs - lastMs);
  const intervals = Math.floor(elapsed / CREDIT_REGEN_INTERVAL_MS);
  if (intervals <= 0) {
    return {
      shouldUpdate: !(user && user.lastCreditRegenAt) || !(user && user.nextCreditAt),
      granted: 0,
      balance: cappedBalance,
      lastCreditRegenAt: new Date(lastMs),
      nextCreditAt: addMs(lastMs, CREDIT_REGEN_INTERVAL_MS),
    };
  }

  const grantable = MAX_CREDITS - cappedBalance;
  const granted = Math.min(intervals, grantable);
  const balance = cappedBalance + granted;
  const consumedIntervals = balance >= MAX_CREDITS ? intervals : granted;
  const lastCreditRegenAt = balance >= MAX_CREDITS
    ? new Date(nowMs)
    : addMs(lastMs, consumedIntervals * CREDIT_REGEN_INTERVAL_MS);

  return {
    shouldUpdate: granted > 0 || currentBalance !== cappedBalance,
    granted,
    balance,
    lastCreditRegenAt,
    nextCreditAt: balance >= MAX_CREDITS ? '' : addMs(toMillis(lastCreditRegenAt), CREDIT_REGEN_INTERVAL_MS),
  };
}

async function applyCreditRegen(user, authContext = {}) {
  if (!user || !user.userKey) return user;
  const regen = computeCreditRegen(user);
  if (!regen.shouldUpdate) {
    return {
      ...user,
      creditsMax: MAX_CREDITS,
      creditRegenIntervalMinutes: Math.floor(CREDIT_REGEN_INTERVAL_MS / 60000),
      nextCreditAt: regen.nextCreditAt || '',
    };
  }

  await db.collection('users').doc(user.userKey).update({
    data: {
      creditsBalance: regen.balance,
      creditsGranted: Number(user.creditsGranted || 0) + regen.granted,
      creditsMax: MAX_CREDITS,
      creditRegenIntervalMinutes: Math.floor(CREDIT_REGEN_INTERVAL_MS / 60000),
      lastCreditRegenAt: regen.lastCreditRegenAt,
      nextCreditAt: regen.nextCreditAt || '',
      updatedAt: db.serverDate(),
    },
  });

  if (regen.granted > 0) {
    await createCreditLog({
      userKey: user.userKey,
      openId: authContext.openId || user.openId || '',
      type: 'REGEN',
      amount: regen.granted,
      balanceAfter: regen.balance,
      reason: 'time based credit regeneration',
    });
  }

  return getUserByKey(user.userKey);
}

async function createCreditLog(data) {
  try {
    await db.collection('creditLogs').add({
      data: {
        ...data,
        createdAt: db.serverDate(),
      },
    });
  } catch (err) {
    if (!isMissingCollectionError(err)) console.warn('[creditLogs] write failed:', errorMessage(err));
  }
}

async function ensureUser(authContext, profile = {}) {
  const userKey = buildUserKey(authContext.openId);
  const now = db.serverDate();
  const normalizedProfile = normalizeProfile(profile);
  let shouldCreate = false;

  try {
    const updateRes = await db.collection('users').doc(userKey).update({
      data: {
        appId: authContext.appId || '',
        unionId: authContext.unionId || '',
        lastLoginAt: now,
        updatedAt: now,
        ...(normalizedProfile.nickName || normalizedProfile.avatarUrl ? { profile: normalizedProfile } : {}),
      },
    });
    shouldCreate = getUpdatedCount(updateRes) === 0;
  } catch (err) {
    if (!isMissingDocError(err)) {
      if (isMissingCollectionError(err)) {
        throw Object.assign(new Error('users collection missing; run initDB'), { code: 3002 });
      }
      throw err;
    }
    shouldCreate = true;
  }

  if (shouldCreate) {
    const user = buildBaseUser(authContext, normalizedProfile, now);
    await db.collection('users').doc(userKey).set({ data: user });
    await createCreditLog({
      userKey,
      openId: authContext.openId,
      type: 'INIT',
      amount: DEFAULT_CREDITS,
      balanceAfter: DEFAULT_CREDITS,
      reason: 'new user credits',
    });
    return user;
  }

  const user = await getUserByKey(userKey);
  if (user && user.creditsBalance === undefined) {
    await db.collection('users').doc(userKey).update({
      data: {
        creditsBalance: DEFAULT_CREDITS,
        creditsGranted: DEFAULT_CREDITS,
        creditsUsed: 0,
        creditsMax: MAX_CREDITS,
        creditRegenIntervalMinutes: Math.floor(CREDIT_REGEN_INTERVAL_MS / 60000),
        lastCreditRegenAt: db.serverDate(),
        nextCreditAt: new Date(Date.now() + CREDIT_REGEN_INTERVAL_MS),
        totalJobs: 0,
        successJobs: 0,
        updatedAt: db.serverDate(),
      },
    });
    await createCreditLog({
      userKey,
      openId: authContext.openId,
      type: 'INIT',
      amount: DEFAULT_CREDITS,
      balanceAfter: DEFAULT_CREDITS,
      reason: 'backfill user credits',
    });
    return applyCreditRegen(await getUserByKey(userKey), authContext);
  }
  return applyCreditRegen(user, authContext);
}

async function getUserByKey(userKey) {
  try {
    const res = await db.collection('users').doc(userKey).get();
    return res && res.data ? res.data : null;
  } catch (err) {
    if (isMissingDocError(err)) return null;
    if (isMissingCollectionError(err)) {
      throw Object.assign(new Error('users collection missing; run initDB'), { code: 3002 });
    }
    throw err;
  }
}

async function updateProfile(authContext, profile) {
  const user = await ensureUser(authContext);
  const nextProfile = {
    ...normalizeProfile(user.profile || {}),
    ...normalizeProfilePatch(profile || {}),
  };
  await db.collection('users').doc(user.userKey).update({
    data: {
      profile: nextProfile,
      updatedAt: db.serverDate(),
    },
  });
  return getUserByKey(user.userKey);
}

function getUpdatedCount(result) {
  if (!result) return 0;
  if (result.stats && typeof result.stats.updated === 'number') return result.stats.updated;
  if (typeof result.updated === 'number') return result.updated;
  if (typeof result.modified === 'number') return result.modified;
  return 0;
}

async function consumeCredit(authContext, jobId, reason = 'generate') {
  const userKey = buildUserKey(authContext.openId);
  await ensureUser(authContext);
  const userBeforeConsume = await getUserByKey(userKey);
  if (userBeforeConsume && (userBeforeConsume.isFrozen || userBeforeConsume.status === 'frozen')) {
    throw Object.assign(new Error('账号已冻结，暂不能生成'), { code: 4003 });
  }
  const balanceBeforeConsume = Number(userBeforeConsume && userBeforeConsume.creditsBalance || 0);
  const nextCreditAtPatch = balanceBeforeConsume >= MAX_CREDITS
    ? {
      lastCreditRegenAt: db.serverDate(),
      nextCreditAt: new Date(Date.now() + CREDIT_REGEN_INTERVAL_MS),
    }
    : {};
  const updateRes = await db.collection('users').where({
    userKey,
    creditsBalance: _.gte(1),
  }).update({
    data: {
      creditsBalance: _.inc(-1),
      creditsUsed: _.inc(1),
      totalJobs: _.inc(1),
      ...nextCreditAtPatch,
      updatedAt: db.serverDate(),
    },
  });
  if (!getUpdatedCount(updateRes)) {
    throw Object.assign(new Error('额度不足'), { code: 4001 });
  }
  const user = await getUserByKey(userKey);
  await createCreditLog({
    userKey,
    openId: authContext.openId,
    type: 'CONSUME',
    amount: -1,
    balanceAfter: user ? Number(user.creditsBalance || 0) : null,
    jobId,
    reason,
  });
  return user;
}

async function refundCredit(authContext, jobId, reason = 'generate failed') {
  const userKey = buildUserKey(authContext.openId);
  const userBeforeRefund = await ensureUser(authContext);
  const nextBalance = Math.min(MAX_CREDITS, Number(userBeforeRefund && userBeforeRefund.creditsBalance || 0) + 1);
  const nextCreditsUsed = Math.max(0, Number(userBeforeRefund && userBeforeRefund.creditsUsed || 0) - 1);
  await db.collection('users').doc(userKey).update({
    data: {
      creditsBalance: nextBalance,
      creditsUsed: nextCreditsUsed,
      creditsMax: MAX_CREDITS,
      creditRegenIntervalMinutes: Math.floor(CREDIT_REGEN_INTERVAL_MS / 60000),
      lastCreditRegenAt: nextBalance >= MAX_CREDITS ? db.serverDate() : (userBeforeRefund.lastCreditRegenAt || db.serverDate()),
      nextCreditAt: nextBalance >= MAX_CREDITS ? '' : (userBeforeRefund.nextCreditAt || new Date(Date.now() + CREDIT_REGEN_INTERVAL_MS)),
      updatedAt: db.serverDate(),
    },
  });
  const user = await getUserByKey(userKey);
  await createCreditLog({
    userKey,
    openId: authContext.openId,
    type: 'REFUND',
    amount: 1,
    balanceAfter: user ? Number(user.creditsBalance || 0) : null,
    jobId,
    reason,
  });
  return user;
}

async function markGenerateSuccess(authContext) {
  const userKey = buildUserKey(authContext.openId);
  await db.collection('users').doc(userKey).update({
    data: {
      successJobs: _.inc(1),
      updatedAt: db.serverDate(),
    },
  });
  return getUserByKey(userKey);
}

async function revertGenerateSuccess(authContext) {
  const userKey = buildUserKey(authContext.openId);
  const user = await getUserByKey(userKey);
  if (!user || Number(user.successJobs || 0) <= 0) return user;

  await db.collection('users').doc(userKey).update({
    data: {
      successJobs: _.inc(-1),
      updatedAt: db.serverDate(),
    },
  });
  return getUserByKey(userKey);
}

module.exports = {
  DEFAULT_CREDITS,
  MAX_CREDITS,
  CREDIT_REGEN_INTERVAL_MS,
  ensureUser,
  updateProfile,
  publicUserDoc,
  consumeCredit,
  refundCredit,
  markGenerateSuccess,
  revertGenerateSuccess,
  isMissingCollectionError,
};
