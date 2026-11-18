'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRecord, validate } = require('../src/lib/loanRecord');

function memoryStore(failOnPut = false) {
  const blobs = new Map();
  return {
    blobs,
    async put(name, content) {
      if (failOnPut) throw new Error('storage unavailable');
      blobs.set(name, content);
    },
    async countPrefix(prefix) {
      return [...blobs.keys()].filter(k => k.startsWith(prefix)).length;
    }
  };
}

const approved = {
  status: 'APPROVED', studentId: 'A1', studentName: 'Anna Test', bookId: '1',
  bookTitle: 'Clean Code', loanPeriodDays: 14, dueDate: '2026-11-24'
};
const reserved = { status: 'RESERVED', studentId: 'A1', studentName: 'Anna Test', bookId: '2', bookTitle: 'Refactoring' };
const fixedNow = new Date('2026-11-10T12:00:00.000Z');

test('T-A1 approved loan is stored as a blob and returns 201 with recordId', async () => {
  const store = memoryStore();
  const r = await createRecord(approved, store, fixedNow, () => 'rec-1');
  assert.equal(r.status, 201);
  assert.equal(r.body.recordId, 'rec-1');
  assert.equal(r.body.queuePosition, null);
  assert.equal(r.body.blobName, 'loans/1/20261110T120000000Z-rec-1.json');
  assert.equal(JSON.parse(store.blobs.get(r.body.blobName)).dueDate, '2026-11-24');
});

test('T-A2 reservations get increasing queue positions per book', async () => {
  const store = memoryStore();
  const r1 = await createRecord(reserved, store, fixedNow, () => 'r1');
  const r2 = await createRecord({ ...reserved, studentId: 'S1' }, store, new Date('2026-11-10T12:00:01Z'), () => 'r2');
  const other = await createRecord({ ...reserved, bookId: '5' }, store, fixedNow, () => 'r3');
  assert.equal(r1.body.queuePosition, 1);
  assert.equal(r2.body.queuePosition, 2);
  assert.equal(other.body.queuePosition, 1, 'queue is separate for another book');
});

test('T-F1 missing studentId -> 400 and nothing stored', async () => {
  const store = memoryStore();
  const r = await createRecord({ ...approved, studentId: undefined }, store);
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'INVALID_REQUEST');
  assert.equal(store.blobs.size, 0);
});

test('T-F2 unknown status -> 400', () => {
  assert.ok(validate({ ...approved, status: 'REJECTED' }).errors.length > 0);
});

test('T-F3 approved loan without valid due date / period -> 400', () => {
  assert.ok(validate({ ...approved, dueDate: '24.11.2026' }).errors.length > 0);
  assert.ok(validate({ ...approved, loanPeriodDays: 0 }).errors.length > 0);
  assert.ok(validate({ ...approved, dueDate: '2026-13-45' }).errors.length > 0);
});

test('T-F4 path-like ids are rejected (no blob path injection)', () => {
  assert.ok(validate({ ...approved, bookId: '../secret' }).errors.length > 0);
});

test('T-F5 non-object body -> 400', async () => {
  assert.equal((await createRecord(null, memoryStore())).status, 400);
  assert.equal((await createRecord([approved], memoryStore())).status, 400);
});

test('T-F6 storage failure -> 500 STORAGE_ERROR', async () => {
  const r = await createRecord(approved, memoryStore(true));
  assert.equal(r.status, 500);
  assert.equal(r.body.error, 'STORAGE_ERROR');
});
