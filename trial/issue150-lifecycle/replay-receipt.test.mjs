import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeOrigin,PLAN_ORIGIN} from './replay-plan.mjs';
import {validateBuildOrigin,BUILD_ORIGIN} from './replay-build.mjs';
import {validateReviewOrigin,REVIEW_ORIGIN} from './replay-review.mjs';
test('origin identities remain immutable and distinct',()=>{
 const origins=[PLAN_ORIGIN,BUILD_ORIGIN,REVIEW_ORIGIN];
 assert.equal(new Set(origins.map(x=>x.runId)).size,3);
 assert.equal(new Set(origins.map(x=>x.artifactId)).size,3);
 for(const o of origins){assert.ok(Object.isFrozen(o));assert.match(o.sourceSha,/^[a-f0-9]{40}$/);assert.match(o.callHash,/^[a-f0-9]{64}$/);assert.match(o.rawHash,/^[a-f0-9]{64}$/)}
});
test('missing or untrusted origin payload cannot be replayed',()=>{
 assert.throws(()=>decodeOrigin('{}','{}'),/prior artifact bytes changed/);
 assert.throws(()=>validateBuildOrigin('{}','export function selectDue(){}','{}'),/earlier build bytes mismatch/);
 assert.throws(()=>validateReviewOrigin('{}','{}','{}','export function selectDue(){}'),/earlier review bytes or verdict mismatch/);
});
