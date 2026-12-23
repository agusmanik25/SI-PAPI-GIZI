import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html=readFileSync(
 new URL('../assets/index.html',import.meta.url),
 'utf8'
);

test('audit viewer does not use incompatible auth listener',()=>{
 assert.doesNotMatch(
  html,/\bauth\.onAuthStateChanged\s*\(/
 );
});

test('existing Firebase listener follows initialization',()=>{
 const init=html.indexOf('auth=A.getAuth(app)');
 const listener=html.indexOf(
  'A.onAuthStateChanged(auth,async user=>{'
 );
 assert.ok(init>=0);
 assert.ok(listener>init);
});

test('auth state changes clear audit viewer',()=>{
 assert.match(
  html,
  /A\.onAuthStateChanged\(auth,async user=>\{\s*resetAuditViewer\(\);/
 );
});

test('dashboard reset clears audit viewer',()=>{
 assert.match(
  html,
  /function resetDashboard\(\)\s*\{\s*resetAuditViewer\(\);/
 );
});

test('unverified cached profile clears audit viewer',()=>{
 assert.match(
  html,
  /if\(next\.metadata\.fromCache\)\{profile=null;resetAuditViewer\(\);/
 );
});

test('non-admin profile clears audit viewer',()=>{
 assert.match(
  html,
  /if\(!uiAuditAuthorized\(user\.uid\)\)resetAuditViewer\(\);/
 );
});
