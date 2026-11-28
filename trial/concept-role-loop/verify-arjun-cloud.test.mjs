import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyArjunCloud} from './verify-arjun-cloud.mjs';
test('actual cloud failure retains one valid independently approved case and stops next',()=>{const r=verifyArjunCloud('trial/openrouter-exact-review/evidence/arjun-cloud-46147329776');assert.equal(r.syntheticPasses,1);assert.equal(r.cases[0].status,'synthetic-case-pass');assert.equal(r.cases[0].screen,13);assert.equal(r.cases[1].status,'author-blocked');assert.equal(r.cases.length,2);assert.equal(r.additionalInferenceCalls,0);assert.equal(r.productionReady,false)});
test('first actual cloud false rejection is not counted as a pass',()=>{const r=verifyArjunCloud('trial/openrouter-exact-review/evidence/arjun-cloud-46147194877');assert.equal(r.syntheticPasses,0);assert.equal(r.cases[0].status,'independent-rejection')});
