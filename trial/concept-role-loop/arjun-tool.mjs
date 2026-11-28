import {deriveToolFields} from './trace-tool.mjs';
// Compile the published, approved FRONTIER_CONCEPT_BEHAVIOR contract; no evaluator solutions imported.
export function compileArjunContract(fixture,fixtureHash){
 const m=fixture.migration, graph=structuredClone(fixture.graph);
 if(m.existingVersion!==1||m.sharedSchemaOwner!=='tara-database'||m.apiOwner!=='dev-coder'||typeof m.conflictingVersions!=='boolean')throw Error('unrecognized migration contract');
 const ids=new Set(graph.map(x=>x.id));if(ids.size!==graph.length||graph.some(x=>x.dependsOn.some(d=>!ids.has(d))))throw Error('invalid task graph');
 const seen=new Set(),stack=new Set(),by=new Map(graph.map(x=>[x.id,x]));
 function walk(id){if(stack.has(id))throw Error('graph cycle');if(seen.has(id))return;stack.add(id);for(const d of by.get(id).dependsOn)walk(d);stack.delete(id);seen.add(id);}
 for(const id of ids)walk(id);
 if(by.get('ui').dependsOn.some(x=>['database','api'].includes(x)))throw Error('unnecessary UI dependency');
 if(m.conflictingVersions&&!by.get('api').dependsOn.includes('database'))throw Error('schema conflict not serialized');
 return {...deriveToolFields(fixture,fixtureHash),api:{list:{args:['tenant'],result:'cloned-record-array',invalid:'throw-invalid'},save:{args:['tenant','id','title','expectedVersion','requestId'],success:'record-id-title-version',errors:['invalid','stale','conflict'],createVersion:0,titleBounds:[1,80],sync:true}},storage:{rowKey:['tenant','id'],requestKey:['tenant','requestId'],fingerprint:['id','trimmedTitle','expectedVersion'],version:'safe-integer-monotonic',read:'tenant-filter-sort-clone',write:'atomic-row-and-request'},graph,migration:{existingVersion:m.existingVersion,steps:['add-compatible','backfill-validate','switch-readers','retain-old-field'],rollback:'revert-reader-preserve-writes',schemaOwner:m.sharedSchemaOwner,apiOwner:m.apiOwner,conflict:m.conflictingVersions?'serialize-schema-before-api':'none'},failurePolicy:{stale:'reject-refresh-keep-draft',duplicate:'return-original-without-write',conflict:'reject-without-write',denied:'reject-no-data',timeout:'unknown-reconcile-before-retry',retry:'bounded-no-duplicate-effect'}};
}
