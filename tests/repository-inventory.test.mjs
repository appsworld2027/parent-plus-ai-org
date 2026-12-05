import test from 'node:test';import assert from 'node:assert/strict';
import {pages,workflowDisposition,summarize,resolveCanonicalRefs} from '../scripts/repository-inventory.mjs';
test('live inventory requires complete page shape and distinguishes main and candidate paths',()=>{
 assert.deepEqual(pages([{workflows:[{id:1}]},{workflows:[{id:2}]}],'workflows'),[{id:1},{id:2}]);
 assert.throws(()=>pages([{bad:[]}],'workflows'),/invalid/);
 const x={state:'active',main:false,candidate:false};
 assert.equal(workflowDisposition({...x,main:true,candidate:true}),'RETAIN_TRACKED');
 assert.equal(workflowDisposition({...x,main:true}),'MAIN_ONLY_PENDING_ADOPTION');
 assert.equal(workflowDisposition({...x,candidate:true}),'CANDIDATE_ONLY');
 assert.equal(workflowDisposition(x),'ACTIVE_ORPHAN_CANDIDATE');
 assert.equal(workflowDisposition({...x,activeRuns:[1]}),'ACTIVE_ORPHAN_BLOCKED_DEPENDENCY');
 assert.equal(workflowDisposition({...x,references:['scripts/x.mjs']}),'ACTIVE_ORPHAN_BLOCKED_DEPENDENCY');
 assert.equal(workflowDisposition({...x,state:'disabled_manually'}),'DISABLED_HISTORICAL');
});
test('inventory counts direct observations, not implied merge status',()=>{
 const s=summarize({branches:[{mainAncestor:false,integrationAncestor:true,candidateAncestor:true}],actions:[{state:'disabled_manually',disposition:'DISABLED_HISTORICAL'}]});
 assert.equal(s.mainAncestors,0);assert.equal(s.integrationAncestors,1);assert.equal(s.disabled,1);
});

import {compareAddedLines} from '../scripts/repository-inventory.mjs';
test('literal hunk reconciliation excludes diff headers and blank additions',()=>{
 const diff='+++ b/x\n+  keep();\n+\n+change();\n-old();';
 assert.deepEqual(compareAddedLines(diff,'keep();\nother();'),{added:2,present:1});
});

test('canonical main is required while the historical integration baseline is optional',()=>{
 assert.deepEqual(resolveCanonicalRefs(new Map([['main','main-sha']])),{main:'main-sha',integration:null});
 assert.deepEqual(resolveCanonicalRefs(new Map([['main','main-sha'],['integration/all-branches-20261130','integration-sha']])),
  {main:'main-sha',integration:'integration-sha'});
 assert.throws(()=>resolveCanonicalRefs(new Map()),/canonical main ref missing/);
});
