import test from 'node:test';
import assert from 'node:assert/strict';
import {irisPatchSections,applyIrisPatch,rejectKnownIrisDefects} from './iris-patch-tool.mjs';
const html='<div id="status" aria-live="polite">Loading</div>\n<div id="title-error" hidden></div>\n'+
'function updateSaveBtn(){ a(); }\n\nfunction renderList(){ }\n\nasync function loadReminders(){ a(); }\n\nasync function saveReminder(){ b(); }\n\nfunction startEdit(id){ }';
test('applies only explicitly selected exact sections without changing untouched content',()=>{
 const ui={...irisPatchSections(html,'ui'),statusMarkup:'<div id="status" role="status">Loading</div>'};
 const changed=applyIrisPatch(html,'ui',ui);
 assert.match(changed,/role="status"/);assert.match(changed,/function renderList\(\)\{ \}/);
 assert.equal(irisPatchSections(changed,'behavior').saveReminder,irisPatchSections(html,'behavior').saveReminder);
});
test('refuses incomplete, ambiguous or out-of-bound patches',()=>{
 const ui=irisPatchSections(html,'ui');
 assert.throws(()=>applyIrisPatch(html,'ui',{...ui,extra:'x'}),/exact patch/);
 assert.throws(()=>applyIrisPatch(html,'ui',{...ui,updateSaveBtn:'function updateSaveBtn(){}</script>'}),/script boundary/);
 assert.throws(()=>irisPatchSections(html+'\n'+ui.statusMarkup,'ui'),/ambiguous/);
});

test('single-function patches isolate sequential repairs and reject extra fields',()=>{
 const a=applyIrisPatch(html,'button',{updateSaveBtn:'function updateSaveBtn() { x(); }'});
 const b=applyIrisPatch(a,'load',{loadReminders:'async function loadReminders() { y(); }'});
 const c=applyIrisPatch(b,'save',{saveReminder:'async function saveReminder() { z(); }'});
 assert.match(c,/function updateSaveBtn\(\) \{ x\(\); \}/);assert.match(c,/async function loadReminders\(\) \{ y\(\); \}/);assert.match(c,/async function saveReminder\(\) \{ z\(\); \}/);
 assert.throws(()=>applyIrisPatch(html,'button',{updateSaveBtn:'function updateSaveBtn(){}',saveReminder:'x'}),/exact patch/);
});

test('known-defect preflight rejects actual observed hallucinations and stale/validation hazards',()=>{
 assert.throws(()=>rejectKnownIrisDefects('save',{saveReminder:'async function saveReminder(){ hideCancelBtn(); }'}),/undefined identifier/);
 assert.throws(()=>rejectKnownIrisDefects('load',{loadReminders:"async function loadReminders(){ if(form.dataset.unavailable === 'true') return; }"}),/blocked refresh/);
 assert.throws(()=>rejectKnownIrisDefects('button',{updateSaveBtn:'function updateSaveBtn(){if(validateTitle(titleInput.value))saveBtn.disabled=true;}'}),/invalid submit/);
 assert.throws(()=>rejectKnownIrisDefects('save',{saveReminder:'async function saveReminder(){await loadReminders();}'}),/false confirmation/);
 assert.equal(rejectKnownIrisDefects('button',{updateSaveBtn:"function updateSaveBtn(){ saveBtn.textContent='Save reminder'; saveBtn.disabled=isOffline; }"}),true);
});
