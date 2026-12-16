'use strict';
const { onRequest } = require('firebase-functions/v2/https');
const { defineString } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const fs = require('node:fs');
const path = require('node:path');
const { createGateway } = require('./gateway');
const { makeSheets } = require('./sheets');
initializeApp();
const SHEET_ID = defineString('SIPAPI_SHEET_ID');
const SHEETS_ACCOUNT = defineString('SIPAPI_SHEETS_ACCOUNT', {
  default: 'sipapi-gizi-sheets@si-papigizi.iam.gserviceaccount.com'
});
const firestore = getFirestore();
const file = name => fs.readFileSync(path.join(__dirname, 'protected', name, 'index.html'), 'utf8');
const gateway = createGateway({
  auth: getAuth(), db: firestore,
  sheets: () => makeSheets({ spreadsheetId: SHEET_ID.value(), targetPrincipal: SHEETS_ACCOUNT.value(), db: firestore }),
  pages: { ncp: file('ncp-care-pro'), 'status-gizi': file('status-gizi') },
  origins: ['https://si-papigizi.web.app', 'https://si-papigizi.firebaseapp.com']
});
exports.gateway = onRequest({
  region: 'asia-southeast1', serviceAccount: 'sipapi-gizi-backend@si-papigizi.iam.gserviceaccount.com',
  minInstances: 0, maxInstances: 2, concurrency: 4, memory: '256MiB', timeoutSeconds: 45,
  invoker: 'public'
}, gateway);
