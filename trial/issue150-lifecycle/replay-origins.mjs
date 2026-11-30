// Historical synthetic provenance only. Never execute recovered model code or issue a grade/approval.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {hash,contractHash,testHash} from './shared.mjs';
import {decodeOrigin,PLAN_ORIGIN} from './replay-plan.mjs';
import {validateBuildOrigin,BUILD_ORIGIN} from './replay-build.mjs';
import {validateReviewOrigin,REVIEW_ORIGIN} from './replay-review.mjs';
const [plan,build,review]=process.argv.slice(2);
assert.ok(plan&&build&&review,'exact three origin directories required');
assert.ok(!process.env.NVIDIA_NIM_API_KEY&&!process.env.GROQ_API_KEY&&!process.env.OPENROUTER_API_KEY&&!process.env.KILO_API_KEY,'key-free audit required');
const read=(dir,file)=>readFile(join(dir,file),'utf8');
const [pc,pr,bc,br,code,rc,rr,verdict]=await Promise.all([
 read(plan,'call.json'),read(plan,'raw.txt'),read(build,'call.json'),read(build,'raw.txt'),read(build,'board.mjs'),read(review,'call.json'),read(review,'raw.txt'),read(review,'review.json')
]);
const original=decodeOrigin(pc,pr);
assert.equal(hash(original.value),BUILD_ORIGIN.planHash,'exact plan/build chain');
validateBuildOrigin(bc,code,br);validateReviewOrigin(rc,verdict,rr,code);
for(const check of [()=>decodeOrigin(pc+' ',pr),()=>decodeOrigin(pc,pr+' '),()=>validateBuildOrigin(bc,code+' ',br),()=>validateBuildOrigin(bc,code,br+' '),()=>validateReviewOrigin(rc,verdict+' ',rr,code),()=>validateReviewOrigin(rc,verdict,rr+' ',code),()=>validateReviewOrigin(rc,verdict,rr,code+' ')]){
 assert.throws(check,/bytes changed|bytes mismatch|byte|mismatch|invalid/i);
}
console.log(JSON.stringify({status:'historical-provenance-only',originRunIds:[PLAN_ORIGIN.runId,BUILD_ORIGIN.runId,REVIEW_ORIGIN.runId],originArtifactIds:[PLAN_ORIGIN.artifactId,BUILD_ORIGIN.artifactId,REVIEW_ORIGIN.artifactId],contractHash,testHash,exactPlanBuildReviewChain:true,tamperRejections:7,newInferenceCalls:0,modelCodeExecuted:false,currentGrade:false,qualification:false,roleAdmission:false}));
