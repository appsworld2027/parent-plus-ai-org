import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyMayaEvidence,validReceipt} from './verify-maya-evidence.mjs';
for(const v of ['normal','edge','adversarial'])test('exact '+v+' Maya artifact and independent review replay without inference',()=>{const r=verifyMayaEvidence(v);assert.equal(r.screenPassed,r.screenExpected);assert.equal(r.review,'APPROVE');assert.equal(r.additionalInferenceCalls,0)});
test('reject tampered author receipt input',()=>{const p='trial/openrouter-exact-review/evidence/maya-normal-structured-20261128/';const r=JSON.parse(readFileSync(p+'author/01.receipt.json')),pre=JSON.parse(readFileSync(p+'preflight.json')),raw=readFileSync(p+'author/01.raw.txt','utf8');assert.equal(validReceipt(raw,r,pre),true);assert.equal(validReceipt(raw+' ',r,pre),false)});
