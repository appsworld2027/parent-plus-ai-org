import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,refClass,registryDisposition} from '../scripts/branch-retention-audit.mjs';
const row={exactHead:true,mainAncestor:true,integrationAncestor:true,prs:[],liveRefs:[]};
test('safe candidate only when exact head is on main and no PR or live ref exists',()=>{
 assert.equal(classify(row),'SAFE_CANDIDATE_IN_REPO');
 assert.equal(classify({...row,exactHead:false}),'BLOCKED_HEAD_CHANGED');
 assert.equal(classify({...row,mainAncestor:false,integrationAncestor:false}),'BLOCKED_SOURCE_UNRETAINED');
 assert.equal(classify({...row,prs:[13]}),'BLOCKED_OPEN_PR');
 assert.equal(classify({...row,liveRefs:['scripts/runtime.mjs']}),'BLOCKED_BRANCH_REFERENCE');
 assert.equal(classify({...row,mainAncestor:false}),'RETAIN_INTEGRATION_ONLY');
});
test('do not treat archival references as executable branch dependencies',()=>{
 assert.equal(refClass('trial/branch-archive/cleanup.md'),'historical');
 assert.equal(refClass('.github/workflows/model-trial.yml'),'execution');
 assert.equal(refClass('scripts/agent-router.mjs'),'execution');
 assert.equal(refClass('governance/POLICY.json'),'policy');
 assert.equal(refClass('tests/branch-retention-audit.test.mjs'),'test');
});
test('registry distinguishes tracked, branch-only and orphan workflows',()=>{
 const base={state:'active',mainPath:false,candidatePath:false,sourceBranches:[]};
 assert.equal(registryDisposition({...base,mainPath:true,candidatePath:true}),'RETAIN_TRACKED');
 assert.equal(registryDisposition({...base,mainPath:true}),'PENDING_CONSOLIDATION');
 assert.equal(registryDisposition({...base,candidatePath:true}),'CANDIDATE_ONLY');
 assert.equal(registryDisposition({...base,sourceBranches:['experiment']}),'ACTIVE_HISTORICAL_BRANCH_ONLY');
 assert.equal(registryDisposition(base),'ACTIVE_ORPHAN_REGISTRATION');
 assert.equal(registryDisposition({...base,state:'disabled_manually'}),'DISABLED_HISTORICAL');
});
