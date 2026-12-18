import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {REFERENCE_SAMPLES} from './reference-samples.mjs';
import {FENTON_PUBLIC_SHA256,parseFentonPublicCSV,auditFenton,fentonTestPoint} from './fenton-lms.mjs';
const file=process.argv[2];
if(!file)throw new Error('Penggunaan: node tools/fenton-qa/audit.mjs /path/CSV-publik');
const b=readFileSync(file),sha256=createHash('sha256').update(b).digest('hex');
if(sha256!==FENTON_PUBLIC_SHA256)throw new Error('SHA-256 berbeda; audit ulang sumber, jangan lanjutkan.');
const table=parseFentonPublicCSV(b.toString('utf8'));
const reference=[];
for(const {sex,age,values,expected} of REFERENCE_SAMPLES)for(const k of ['w','l','h']){
 const actual=fentonTestPoint(table,sex,k,196,age,values[k],k==='w'?'g':'cm');
 const [expectedZ,expectedP]=expected[k],z=Number(actual.z.toFixed(3)),p=Math.round(actual.p);
 assert.equal(z,expectedZ,'Z-score berbeda dari pembanding manual');
 assert.equal(p,expectedP,'Persentil berbeda dari pembanding manual');
 reference.push({sex,day:196+age,metric:k,actualZ:z,actualP:p,expectedZ,expectedP});
}
console.log(JSON.stringify({status:'OFFLINE QA ONLY — bukan validasi klinis',sha256,...auditFenton(table),
 referenceMatches:reference.length,reference},null,2));
