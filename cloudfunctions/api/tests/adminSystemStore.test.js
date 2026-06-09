const assert = require('assert');
const fs = require('fs');
const path = require('path');

const systemStore = require('../handlers/adminSystemStore');
const adminSystemStoreSource = fs.readFileSync(path.join(__dirname, '..', 'handlers', 'adminSystemStore.js'), 'utf8');
const userStoreSource = fs.readFileSync(path.join(__dirname, '..', 'handlers', 'userStore.js'), 'utf8');

function testNormalizeUserStatus() {
  assert.strictEqual(systemStore.normalizeUserStatus('active'), 'active');
  assert.strictEqual(systemStore.normalizeUserStatus('frozen'), 'frozen');
  assert.throws(
    () => systemStore.normalizeUserStatus('deleted'),
    (err) => err && err.code === 1001 && /status/i.test(err.message)
  );
}

function testNormalizeUserRemark() {
  assert.strictEqual(systemStore.normalizeUserRemark('  needs review  '), 'needs review');
  assert.strictEqual(systemStore.normalizeUserRemark('x'.repeat(520)).length, 240);
}

function testBuildUserListQuery() {
  assert.deepStrictEqual(systemStore.buildUserListQuery({
    keyword: ' user_1 ',
    status: 'frozen',
    page: '3',
    pageSize: '80',
    sortBy: 'createdAt',
    sortOrder: 'asc',
  }), {
    keyword: 'user_1',
    status: 'frozen',
    page: 3,
    pageSize: 80,
    skip: 160,
    sortBy: 'createdAt',
    sortOrder: 'asc',
  });
}

function testPublicUserForAdminIncludesOperationsFields() {
  const user = systemStore.publicUserForAdmin({
    userKey: 'u_1',
    openId: 'openid-1234567890',
    unionId: 'union-1234567890',
    profile: { nickName: 'Ada', avatarUrl: 'cloud://avatar' },
    creditsBalance: 8,
    creditsGranted: 11,
    creditsUsed: 3,
    totalJobs: 9,
    successJobs: 5,
    isFrozen: true,
    remark: 'VIP support',
  });

  assert.strictEqual(user.status, 'frozen');
  assert.strictEqual(user.remark, 'VIP support');
  assert.strictEqual(user.failJobs, 4);
  assert.strictEqual(user.profile.nickName, 'Ada');
  assert.ok(user.openIdMasked.includes('...'));
}

function extractFunction(source, name) {
  const asyncMarker = `async function ${name}`;
  const marker = `function ${name}`;
  let start = source.indexOf(asyncMarker);
  if (start < 0) start = source.indexOf(marker);
  if (start < 0) throw new Error(`Unable to find ${name}`);
  let depth = 0;
  let end = -1;
  for (let i = source.indexOf('{', start); i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  if (end < 0) throw new Error(`Unable to extract ${name}`);
  return source.slice(start, end);
}

function testCreditAdjustmentWritesLogBeforeBalance() {
  const source = adminSystemStoreSource.slice(adminSystemStoreSource.indexOf('async function adjustUserCredits'));
  const logIndex = source.indexOf('CREDIT_LOGS_COLLECTION).add');
  const updateIndex = source.indexOf('USERS_COLLECTION).doc(userKey).update');
  const conditionalUpdateIndex = source.indexOf('USERS_COLLECTION).where');
  assert.ok(logIndex > 0, 'credit log insert should exist');
  assert.ok(updateIndex > 0 || conditionalUpdateIndex > 0, 'user balance update should exist');
  assert.ok(logIndex < Math.min(
    updateIndex > 0 ? updateIndex : Number.MAX_SAFE_INTEGER,
    conditionalUpdateIndex > 0 ? conditionalUpdateIndex : Number.MAX_SAFE_INTEGER
  ), 'credit log must be inserted before balance update');
  assert.ok(source.includes('effectiveAmount'), 'credit adjustment should use actual applied amount');
  assert.ok(source.includes('_.inc(effectiveAmount)'), 'credit adjustment should increment instead of overwriting balance');
}

function testFrozenUsersCannotConsumeCredits() {
  const source = extractFunction(userStoreSource, 'consumeCredit');
  assert.ok(source.includes('userBeforeConsume.isFrozen'), 'consumeCredit should check isFrozen');
  assert.ok(source.includes("userBeforeConsume.status === 'frozen'"), 'consumeCredit should check frozen status');
  assert.ok(source.includes('4003'), 'frozen account rejection should use a stable error code');
}

function run() {
  testNormalizeUserStatus();
  testNormalizeUserRemark();
  testBuildUserListQuery();
  testPublicUserForAdminIncludesOperationsFields();
  testCreditAdjustmentWritesLogBeforeBalance();
  testFrozenUsersCannotConsumeCredits();
  console.log('adminSystemStore tests passed');
}

run();
