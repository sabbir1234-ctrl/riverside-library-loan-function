'use strict';
const crypto = require('node:crypto');

const ID_PATTERN = /^[A-Za-z0-9_-]{1,20}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = ['APPROVED', 'RESERVED'];

/**
 * Validates the JSON body sent by the Camunda REST connector.
 * Returns { errors: string[], value: object }.
 */
function validate(body) {
  const errors = [];
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { errors: ['Body must be a JSON object'], value: null };
  }

  if (!STATUSES.includes(body.status)) {
    errors.push(`status must be one of ${STATUSES.join(', ')}`);
  }
  if (typeof body.studentId !== 'string' || !ID_PATTERN.test(body.studentId)) {
    errors.push('studentId is required (1-20 letters, digits, - or _)');
  }
  if (typeof body.bookId !== 'string' || !ID_PATTERN.test(body.bookId)) {
    errors.push('bookId is required (1-20 letters, digits, - or _)');
  }
  if (typeof body.bookTitle !== 'string' || body.bookTitle.trim() === '' || body.bookTitle.length > 200) {
    errors.push('bookTitle is required (max 200 characters)');
  }
  if (body.studentName !== undefined && body.studentName !== null &&
      (typeof body.studentName !== 'string' || body.studentName.length > 100)) {
    errors.push('studentName must be a string (max 100 characters)');
  }
  if (body.status === 'APPROVED') {
    if (!Number.isInteger(body.loanPeriodDays) || body.loanPeriodDays < 1 || body.loanPeriodDays > 60) {
      errors.push('loanPeriodDays must be an integer between 1 and 60 for APPROVED loans');
    }
    if (typeof body.dueDate !== 'string' || !DATE_PATTERN.test(body.dueDate) ||
        Number.isNaN(Date.parse(body.dueDate))) {
      errors.push('dueDate must be a valid date in the format YYYY-MM-DD for APPROVED loans');
    }
  }
  return { errors, value: errors.length ? null : body };
}

/**
 * Stores the record and returns { status, body } (HTTP status + JSON body).
 * `store` must offer: put(blobName, jsonString) and countPrefix(prefix).
 */
async function createRecord(body, store, now = new Date(), newId = () => crypto.randomUUID()) {
  const { errors, value } = validate(body);
  if (errors.length) {
    return { status: 400, body: { error: 'INVALID_REQUEST', details: errors } };
  }

  const recordId = newId();
  const storedAt = now.toISOString();
  const stamp = storedAt.replace(/[-:.]/g, '');
  const isReservation = value.status === 'RESERVED';
  const folder = isReservation ? 'reservations' : 'loans';
  const blobName = `${folder}/${value.bookId}/${stamp}-${recordId}.json`;

  try {
    let queuePosition = null;
    if (isReservation) {
      // position in the queue = number of reservations already stored for this book + 1
      queuePosition = (await store.countPrefix(`reservations/${value.bookId}/`)) + 1;
    }
    const record = { recordId, storedAt, queuePosition, ...value };
    await store.put(blobName, JSON.stringify(record, null, 2));
    return { status: 201, body: { recordId, blobName, queuePosition, storedAt } };
  } catch (err) {
    return { status: 500, body: { error: 'STORAGE_ERROR', details: [String(err && err.message || err)] } };
  }
}

module.exports = { validate, createRecord };
