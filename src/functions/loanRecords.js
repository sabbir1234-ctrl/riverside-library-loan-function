'use strict';
const { app } = require('@azure/functions');
const { createRecord } = require('../lib/loanRecord');
const { createBlobStore } = require('../lib/blobStore');

/**
 * POST /api/loan-records
 * Called by the Camunda REST connector (authLevel "function" -> header x-functions-key).
 * 201 -> stored, 400 -> invalid input, 500 -> storage problem.
 */
app.http('loanRecords', {
  methods: ['POST'],
  authLevel: 'function',
  route: 'loan-records',
  handler: async (request, context) => {
    let body;
    try {
      body = await request.json();
    } catch {
      return { status: 400, jsonBody: { error: 'INVALID_REQUEST', details: ['Body is not valid JSON'] } };
    }

    let store;
    try {
      store = createBlobStore();
    } catch (err) {
      context.error(err.message);
      return { status: 500, jsonBody: { error: 'CONFIGURATION_ERROR', details: [err.message] } };
    }

    const result = await createRecord(body, store);
    context.log(`loan-records -> ${result.status} ${result.body.blobName || result.body.error}`);
    return { status: result.status, jsonBody: result.body };
  }
});
