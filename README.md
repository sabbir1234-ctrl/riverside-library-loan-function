# Riverside Library — Loan Records (Azure Function)

A serverless HTTP API that the Camunda process **"Riverside Library — Borrow a Book"** calls to store loan receipts and reservations in **Azure Blob Storage**.
I built it for my process-automation coursework at Vilnius University Šiauliai Academy (autumn 2026).

![Node.js](https://img.shields.io/badge/Node.js-20-green?logo=node.js) ![Azure Functions](https://img.shields.io/badge/Azure%20Functions-v4-0078D4?logo=microsoftazure) ![Tests](https://img.shields.io/badge/tests-node%3Atest-brightgreen)

## How it fits together

```
Camunda BPMN process ──REST connector──▶ POST /api/loan-records ──▶ Azure Blob Storage
   (Borrow a Book)      x-functions-key       (this function)         container: loan-records
```

## API

`POST /api/loan-records` (auth level: `function`)

| Status | Meaning |
|--------|---------|
| `201` | Record validated and stored |
| `400` | Invalid JSON or failed validation (returns a `details` array) |
| `500` | Storage or configuration problem |

Input is validated before anything is written. For example, a `bookId` like `../secret` is rejected, so a blob path can't escape the container.

## Project structure

```
src/functions/loanRecords.js   HTTP trigger and response codes
src/lib/loanRecord.js          validation and record building
src/lib/blobStore.js           Azure Blob Storage wrapper
test/loanRecord.test.js        unit tests (node:test)
```

## Run locally

```bash
npm install
cp local.settings.sample.json local.settings.json   # add your storage connection string here
npm test
npm start            # needs Azure Functions Core Tools
```

`local.settings.json` is git-ignored, so secrets are never committed.

## Related

The BPMN/DMN models that use this function are in
[enterprise-architecture-bpm-models](https://github.com/sabbir1234-ctrl/enterprise-architecture-bpm-models).
