import test from 'node:test';
import assert from 'node:assert/strict';
import {matches,scopeForPaths,scopeFromPages} from '../scripts/ci-scope.mjs';
test('frontier regression routing keeps path boundaries and exact original coverage',()=>{
 assert.equal(matches('fixtures/frontier/iris-runner/x/Dockerfile','fixtures/frontier/iris-runner/**'),true);
 assert.equal(matches('scripts/frontier-plan-producer.mjs','scripts/frontier-*.mjs'),true);
 assert.equal(matches('scripts/frontier-x/y.mjs','scripts/frontier-*.mjs'),false);
 assert.deepEqual(scopeForPaths(['README.md']),{plan:false,receipt:false,iris:false,inventory:false});
 assert.deepEqual(scopeForPaths(['scripts/frontier-plan-producer.mjs']),{plan:true,receipt:true,iris:false,inventory:false});
 assert.equal(scopeForPaths(['fixtures/frontier/iris-runner/Dockerfile']).iris,true);
 assert.equal(scopeForPaths(['fixtures/reminder-board/index.html']).iris,true);
 assert.equal(scopeForPaths(['tests/reminder-board-browser.test.mjs']).iris,true);
 assert.equal(scopeForPaths(['trial/frontier-fcc-offline/probe.py']).plan,true);
});
test('unknown or incomplete inventory runs safe gates and considers old rename paths',()=>{
 const all={plan:true,receipt:true,iris:true,inventory:true};
 assert.deepEqual(scopeForPaths(['.github/workflows/quality.yml']),all);
 assert.deepEqual(scopeFromPages([[{filename:'README.md'}]],2),all);
 assert.deepEqual(scopeFromPages(null,0),all);
 assert.equal(scopeFromPages([[{filename:'new.md',previous_filename:'scripts/frontier-plan-producer.mjs'}]],1).plan,true);
});

import {readFileSync,existsSync} from 'node:fs';
import {parseDocument} from 'yaml';
test('consolidated quality preserves distinct checks and guards, removes only redundant workflow files',()=>{
 const workflow=parseDocument(readFileSync(new URL('../.github/workflows/quality.yml',import.meta.url),'utf8')).toJS();
 for(const j of ['quality','plan-producer-regression','receipt-regression','iris-browser','concept-regression','offline-adapter-probe','recovery-live','repository-inventory'])assert.ok(workflow.jobs[j],j);
 assert.deepEqual(workflow.on.push.branches,['main']);
 assert.equal(workflow.on.workflow_dispatch.inputs.offline_fcc_probe.default,false);
 assert.equal(workflow.on.workflow_dispatch.inputs.extended_isolation.default,false);
 assert.match(workflow.jobs['offline-adapter-probe'].if,/feat\/frontier-fcc-offline-/);
 assert.match(workflow.jobs['concept-regression'].if,/github.event_name == 'push'/);
 assert.deepEqual(workflow.jobs['repository-inventory'].permissions,{contents:'read',actions:'read','pull-requests':'read'});
 for(const path of ['frontier-plan-tests.yml','frontier-concept.yml','frontier-iris.yml','frontier-receipts.yml','frontier-planning.yml'])assert.equal(existsSync(new URL('../.github/workflows/'+path,import.meta.url)),false);
});
