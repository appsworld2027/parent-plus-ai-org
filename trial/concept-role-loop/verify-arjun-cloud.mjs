import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {canonicalHash,rubric} from '../../scripts/frontier-admission.mjs';
import {prepareFrontierCasebook,intakeFrontierArtifact} from '../../scripts/frontier-casebook.mjs';
import {conceptFixture,evaluateConceptArtifact} from '../../scripts/frontier-concept-evaluator.mjs';
import {validReceipt} from './verify-maya-evidence.mjs';
import {validMayaReview} from './review-gate.mjs';
const base='trial/openrouter-exact-review/evidence';
const read=(d,n)=>JSON.parse(readFileSync(join(d,n),'utf8'));
export function verifyArjunCase(variant,author,review){
 const role='arjun-cpto',fixture=conceptFixture(role,variant);
 if(!existsSync(join(author,'artifact.json')))return {variant,status:'author-blocked',failure:existsSync(join(author,'result.json'))?read(author,'result.json').failure:'not-attempted'};
 const a=read(author,'artifact.json'),book=prepareFrontierCasebook({sourceSha:'cf041948862dd5523d55c527109a02c20169cdff',seed:'issue129-nim-20261128',roleDefinitions:Object.fromEntries(rubric.roles.map(({role:r})=>[r,readFileSync('org/agents/'+r+'.md','utf8')]))}),caseSpec=book.cases.find(x=>x.fixture.role===role&&x.fixture.variant===variant),recomputed=intakeFrontierArtifact(caseSpec.fixture,{files:a.files}),grade=evaluateConceptArtifact(role,variant,a.files);
 if(recomputed.artifactHash!==a.artifactHash||!grade.screenPassed)throw Error('invalid author artifact binding');
 if(!existsSync(join(review,'result.json')))return {variant,status:'review-not-attempted',artifactHash:a.artifactHash,screen:grade.passed};
 const result=read(review,'result.json');
 if(result.status==='blocked')return {variant,status:'review-blocked',artifactHash:a.artifactHash,screen:grade.passed,failure:result.failure};
 const packet=read(review,'packet.json'),pre=read(review,'preflight.json'),r=read(review,'review/01.receipt.json'),raw=readFileSync(join(review,'review/01.raw.txt'),'utf8'),d=JSON.parse(raw),c=JSON.parse(a.files.find(f=>f.path==='interfaces.json').content),md=a.files.find(f=>f.path==='architecture.md').content,evidence={E1:c.options,E2:{api:c.api,storage:c.storage},E3:{graph:c.graph,capacity:fixture.capacity},E4:c.migration,E5:{failurePolicy:c.failurePolicy,observed:c.observed,scope:c.scope},E6:c.handoff,E7:md,E8:{acceptance:c.acceptance,states:c.states}};
 if(packet.artifactHash!==a.artifactHash||result.artifactHash!==a.artifactHash||canonicalHash(packet.evidence)!==canonicalHash(evidence)||canonicalHash(packet.sourceEvidence)!==canonicalHash(fixture.sources)||pre.scope!==canonicalHash({model:pre.model,packet})||!validReceipt(raw,r,pre)||!validMayaReview(d)||packet.authors.includes(r.model)||canonicalHash(d)!==canonicalHash(read(review,'decision.json'))||!result.valid||result.modelDecision!==d.verdict)throw Error('invalid independent review binding');
 return {variant,status:d.verdict==='APPROVE'?'synthetic-case-pass':'independent-rejection',artifactHash:a.artifactHash,screen:grade.passed,expected:grade.expected,review:d.verdict,defects:d.checks.filter(x=>!x.pass),qualification:false,productionReady:false};
}
export function verifyArjunCloud(root){
 const cases=[];
 if(existsSync(join(root,'Q010-review')))cases.push(verifyArjunCase('normal',join(base,'arjun-normal-handoff-replay-20261128'),join(root,'Q010-review')));
 for(const variant of ['edge','adversarial'])if(existsSync(join(root,variant+'-author')))cases.push(verifyArjunCase(variant,join(root,variant+'-author'),join(root,variant+'-review')));
 return {cases,syntheticPasses:cases.filter(x=>x.status==='synthetic-case-pass').length,additionalInferenceCalls:0,qualification:false,productionReady:false};
}
if(process.argv[1]?.endsWith('verify-arjun-cloud.mjs')&&process.argv[2])console.log(JSON.stringify(verifyArjunCloud(process.argv[2])));
