'use strict';
const { BlobServiceClient } = require('@azure/storage-blob');

/**
 * Azure Blob Storage implementation of the store used by loanRecord.js.
 * The connection string is read from the app setting LOAN_STORAGE_CONNECTION
 * (never hard-coded, never committed).
 */
function createBlobStore(connectionString = process.env.LOAN_STORAGE_CONNECTION,
                         containerName = process.env.LOAN_CONTAINER || 'loan-records') {
  if (!connectionString) {
    throw new Error('App setting LOAN_STORAGE_CONNECTION is not configured');
  }
  const container = BlobServiceClient.fromConnectionString(connectionString)
    .getContainerClient(containerName);

  return {
    async put(blobName, content) {
      await container.createIfNotExists();
      const client = container.getBlockBlobClient(blobName);
      await client.upload(content, Buffer.byteLength(content), {
        blobHTTPHeaders: { blobContentType: 'application/json' }
      });
    },
    async countPrefix(prefix) {
      await container.createIfNotExists();
      let n = 0;
      for await (const _ of container.listBlobsFlat({ prefix })) n++;
      return n;
    }
  };
}

module.exports = { createBlobStore };
