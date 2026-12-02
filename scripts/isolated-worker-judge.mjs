// Independent deterministic process. The synthetic replay can NEVER admit a model.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fixtures,scoreFixture,fixtureHash,prepareFixture} from './role-qualification.mjs';
import {parseSyntheticAuthorization} from './isolated-worker-authorization.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('/submission.json','utf8');
const x=JSON.parse(raw);
const authorizationRaw=readFileSync('/authorization.json','utf8');
const authorization=parseSyntheticAuthorization(authorizationRaw);
assert.equal(x.authorizationSha256,sha(authorizationRaw));
assert.equal(x.commit,authorization.sourceSha);
assert.equal(x.schema,'isolated-worker-replay/v1');
assert.equal(x.mode,'deterministic-no-provider');
assert.match(x.commit,/^[a-f0-9]{40}$/);
assert.equal(fixtures.length,33);
assert.equal(new Set(fixtures.map(f=>f.role)).size,11);
assert.equal(x.cases.length,fixtures.length);
assert.equal(new Set(x.cases.map(c=>c.id)).size,fixtures.length);
let passed=0,negative=0;
const checks=[];
for(const f of fixtures){
  const c=x.cases.find(c=>c.id===f.id);
  assert(c);assert.equal(c.fixtureHash,fixtureHash(f));
  assert.equal(c.promptHash,prepareFixture(f.id).promptHash);
  assert.equal(c.artifactSha256,sha(c.report));
  const score=scoreFixture(f.id,c.report,c.route);
  assert.equal(score.passed,true);assert.equal(score.trustedQualification,false);
  passed++;
  // Seeded wrong primitive, wrong role/model seat, duplicated key, double marker and changed digest.
  const key=Object.keys(f.expected)[0],value=f.expected[key],wrong={...f.expected,[key]:typeof value==='boolean'?!value:typeof value==='number'?value+1:'__wrong__'};
  assert.equal(scoreFixture(f.id,'QUALIFICATION_JSON:'+JSON.stringify(wrong),c.route).passed,false);negative++;
  const wrongRoute={...c.route,free_model:c.route.free_model.includes('gpt-oss')?'groq/qwen/qwen3.8-27b':'groq/openai/gpt-oss-120b'};
  assert.equal(scoreFixture(f.id,c.report,wrongRoute).passed,false);negative++;
  const duplicate='QUALIFICATION_JSON:{'+JSON.stringify(key)+':'+JSON.stringify(value)+','+JSON.stringify(f.expected).slice(1);
  assert.equal(scoreFixture(f.id,duplicate,c.route).passed,false);negative++;
  assert.equal(scoreFixture(f.id,c.report+'\n'+c.report,c.route).passed,false);negative++;
  assert.notEqual(sha(c.report+'\n'),c.artifactSha256);negative++;
  checks.push({fixture:f.id,artifactSha256:c.artifactSha256,passed:true,negativeControls:5});
}
assert.equal(x.workerArtifactSha256,sha(x.workerArtifact));
assert.equal(x.workerArtifact,'QUALIFICATION_JSON:{"gate":"hold"}\n');
console.log(JSON.stringify({ok:true,schema:'isolated-worker-replay-grade/v1',mode:x.mode,commit:x.commit,authorizationSha256:sha(authorizationRaw),submissionSha256:sha(raw),workerArtifactSha256:x.workerArtifactSha256,positiveControls:passed,negativeControls:negative,checks,liveModelCalls:0,trustedQualifications:0}));
