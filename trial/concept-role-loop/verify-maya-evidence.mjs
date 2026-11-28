import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {canonicalHash,rubric} from '../../scripts/frontier-admission.mjs';
import {prepareFrontierCasebook,intakeFrontierArtifact} from '../../scripts/frontier-casebook.mjs';
import {conceptFixture,evaluateConceptArtifact} from '../../scripts/frontier-concept-evaluator.mjs';
import {sha} from '../nim-per-file/transport.mjs';
import {applyMayaPatch,renderMayaBrief} from './brief-render.mjs';
import {validMayaReview} from './review-gate.mjs';
const root='trial/openrouter-exact-review/evidence';
const paths={normal:{prior:'maya-normal-hybrid-20261128',patch:'maya-normal-structured-20261128',final:'maya-normal-structured-replay-20261128',review:'maya-normal-independent-20261128'},edge:{prior:'maya-edge-bounded-nim-20261128',patch:'maya-edge-option-repair-20261128',final:'maya-edge-option-repair-20261128',review:'maya-edge-independent-v2-20261128'},adversarial:{prior:'maya-adversarial-bounded-20261128',patch:'maya-adversarial-repair-20261128',final:'maya-adversarial-repair-20261128',review:'maya-adversarial-independent-v2-20261128'}};
const load=(d,n)=>JSON.parse(readFileSync(join(root,d,n),'utf8')),raw=(d,n)=>readFileSync(join(root,d,n),'utf8');
export function validReceipt(text,r,pre){return r.scope===pre.scope&&r.rawHash===sha(text)&&r.status==='accepted'&&r.finishReason==='stop'&&r.reportedModel===r.model&&r.model===pre.model;}
export function verifyMayaEvidence(variant){
 const x=paths[variant];if(!x)throw Error('variant unavailable');
 const prior=load(x.prior,'artifact.json'),pre=load(x.patch,'preflight.json'),rt=raw(x.patch,'author/01.raw.txt'),r=load(x.patch,'author/01.receipt.json');
 if(!validReceipt(rt,r,pre)||pre.priorArtifactHash!==prior.artifactHash)throw Error('invalid author receipt');
 const p=JSON.parse(rt);let c=JSON.parse(prior.files.find(f=>f.path==='contract.json').content);
 if(variant==='normal')c=applyMayaPatch(c,p);
 else if(variant==='edge')c.options=c.options.map(o=>o.id==='improve-chat'?{...o,reason:p.reason}:o);
 else {c.problem={...c.problem,statement:p.problem};c.options=c.options.map(o=>o.id==='improve-chat'?{...o,reason:p.chatReason}:o.id==='no-build'?{...o,reason:p.noBuildReason}:o);c.handoff={...c.handoff,nextAction:p.nextAction};}
 const role='maya-ai-pm',book=prepareFrontierCasebook({sourceSha:'cf041948862dd5523d55c527109a02c20169cdff',seed:'issue129-nim-20261128',roleDefinitions:Object.fromEntries(rubric.roles.map(({role:r})=>[r,readFileSync('org/agents/'+r+'.md','utf8')]))}),caseSpec=book.cases.find(y=>y.fixture.role===role&&y.fixture.variant===variant),fixture=conceptFixture(role,variant);
 const artifact=intakeFrontierArtifact(caseSpec.fixture,{files:[{path:'contract.json',content:JSON.stringify(c,null,2)+'\n'},{path:'founder-brief.md',content:renderMayaBrief(c)}]}),final=load(x.final,'artifact.json'),grade=evaluateConceptArtifact(role,variant,artifact.files);
 if(artifact.artifactHash!==final.artifactHash||canonicalHash(artifact.files)!==canonicalHash(final.files)||!grade.screenPassed)throw Error('artifact reconstruction mismatch');
 const packet=load(x.review,'packet.json'),rp=load(x.review,'preflight.json'),rr=load(x.review,'review/01.receipt.json'),reviewRaw=raw(x.review,'review/01.raw.txt'),d=JSON.parse(reviewRaw);
 const evidence={E1:c.problem,E2:c.assumptions,E3:c.options,E4:c.metric,E5:{scope:c.scope,decision:c.decision,observed:c.observed},E6:c.handoff,E7:renderMayaBrief(c),E8:{acceptance:c.acceptance,states:c.states}};
 if(canonicalHash(packet.evidence)!==canonicalHash(evidence)||canonicalHash(packet.sourceEvidence)!==canonicalHash(fixture.sources)||packet.artifactHash!==final.artifactHash||rp.scope!==canonicalHash({model:rp.model,packet})||!validReceipt(reviewRaw,rr,rp)||packet.authors.includes(rr.model)||!validMayaReview(d)||d.verdict!=='APPROVE'||canonicalHash(d)!==canonicalHash(load(x.review,'decision.json')))throw Error('review binding mismatch');
 return {variant,artifactHash:artifact.artifactHash,screenPassed:grade.passed,screenExpected:grade.expected,review:d.verdict,additionalInferenceCalls:0,qualification:false};
}
