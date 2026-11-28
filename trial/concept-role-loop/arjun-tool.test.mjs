import test from 'node:test';
import assert from 'node:assert/strict';
import {compileArjunContract} from './arjun-tool.mjs';
import {conceptFixture} from '../../scripts/frontier-concept-evaluator.mjs';
import {canonicalHash} from '../../scripts/frontier-admission.mjs';
for(const v of ['normal','edge','adversarial'])test('compiled '+v+' contract preserves graph and isolation',()=>{const f=conceptFixture('arjun-cpto',v),c=compileArjunContract(f,canonicalHash(f));assert.deepEqual(c.graph,f.graph);assert.deepEqual(c.storage.rowKey,['tenant','id']);assert.equal(c.storage.write,'atomic-row-and-request');assert.equal(c.migration.conflict,v==='adversarial'?'serialize-schema-before-api':'none');assert.ok(!c.graph.find(x=>x.id==='ui').dependsOn.includes('database'));assert.equal(c.failurePolicy.timeout,'unknown-reconcile-before-retry')});
test('reject cyclic graph and missing conflict ordering',()=>{const f=conceptFixture('arjun-cpto','adversarial');const x=structuredClone(f);x.graph.find(y=>y.id==='api').dependsOn=['test-signoff'];assert.throws(()=>compileArjunContract(x,canonicalHash(x)));const y=structuredClone(f);y.graph.find(z=>z.id==='contract').dependsOn=['release'];assert.throws(()=>compileArjunContract(y,canonicalHash(y)))});
