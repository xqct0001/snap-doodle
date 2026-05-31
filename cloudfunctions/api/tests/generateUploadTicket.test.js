const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const generateSource = fs.readFileSync(path.join(__dirname, '..', 'handlers', 'generate.js'), 'utf8');

function extractFunction(name) {
  const marker = `function ${name}`;
  const asyncMarker = `async function ${name}`;
  let start = generateSource.indexOf(asyncMarker);
  if (start < 0) start = generateSource.indexOf(marker);
  if (start < 0) throw new Error(`Unable to find ${name}`);
  let depth = 0;
  let end = -1;
  for (let i = generateSource.indexOf('{', start); i < generateSource.length; i += 1) {
    if (generateSource[i] === '{') depth += 1;
    if (generateSource[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  if (end < 0) throw new Error(`Unable to extract ${name}`);
  return generateSource.slice(start, end);
}

function createDb(ticket, updateResult) {
  const collections = [];
  const db = {
    command: {
      neq: (value) => ({ $neq: value }),
      gte: (value) => ({ $gte: value }),
    },
    serverDate: () => new Date('2026-05-31T00:00:00.000Z'),
    collection(name) {
      const collection = {
        name,
        lastWhere: null,
        doc(id) {
          return {
            get: async () => ({ data: ticket && id === ticket.uploadTicket ? ticket : null }),
            update: async () => updateResult,
          };
        },
        where(query) {
          collection.lastWhere = query;
          return {
            update: async ({ data }) => {
              collection.lastUpdateData = data;
              return updateResult;
            },
          };
        },
      };
      collections.push(collection);
      return collection;
    },
  };
  return { db, collections };
}

function loadTicketHelpers(db) {
  const context = {
    db,
    Date,
    String,
    Object,
    Error,
  };
  const source = [
    extractFunction('errorMessage'),
    extractFunction('messageIncludes'),
    extractFunction('isMissingCollectionError'),
    extractFunction('getUpdateCount'),
    extractFunction('verifyUploadTicket'),
    extractFunction('markUploadTicketConsumed'),
    'globalThis.helpers = { verifyUploadTicket, markUploadTicketConsumed };',
  ].join('\n');
  vm.runInNewContext(source, context);
  return context.helpers;
}

async function testConsumedTicketIsRejected() {
  const ticket = {
    uploadTicket: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    openId: 'openid-1',
    jobId: 'job-1',
    cloudPath: 'uploads/user/job-1_source.jpg',
    status: 'CONSUMED',
    expireAt: new Date(Date.now() + 60000),
  };
  const { db } = createDb(ticket, { stats: { updated: 1 } });
  const helpers = loadTicketHelpers(db);

  await assert.rejects(
    () => helpers.verifyUploadTicket(ticket.uploadTicket, 'job-1', 'cloud://env/uploads/user/job-1_source.jpg', 'openid-1'),
    (err) => err && err.code === 1005 && /upload ticket/i.test(err.message)
  );
}

async function testTicketConsumeRequiresPendingTransition() {
  const ticket = {
    uploadTicket: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    openId: 'openid-2',
    jobId: 'job-2',
    cloudPath: 'uploads/user/job-2_source.jpg',
    status: 'PENDING',
    expireAt: new Date(Date.now() + 60000),
  };
  const { db, collections } = createDb(ticket, { stats: { updated: 0 } });
  const helpers = loadTicketHelpers(db);

  await assert.rejects(
    () => helpers.markUploadTicketConsumed(ticket.uploadTicket, 'job-2', 'openid-2'),
    (err) => err && err.code === 1005 && /upload ticket/i.test(err.message)
  );

  const uploadTickets = collections.find((collection) => collection.name === 'uploadTickets');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(uploadTickets.lastWhere)), {
    uploadTicket: ticket.uploadTicket,
    openId: 'openid-2',
    jobId: 'job-2',
    status: 'PENDING',
  });
}

(async () => {
  await testConsumedTicketIsRejected();
  await testTicketConsumeRequiresPendingTransition();
  console.log('generate upload ticket tests passed');
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
