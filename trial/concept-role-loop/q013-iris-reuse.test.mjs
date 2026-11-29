import test from 'node:test';
import assert from 'node:assert/strict';
import {sha} from '../nim-per-file/transport.mjs';
import { validateIrisWalkthrough, validateIrisReview, validatePriorBoardReceipt } from './q013-iris-reuse-runner.mjs';

const rubric = {
  checks: [
    { id:'c1', points:22 },{ id:'c2', points:18 },{ id:'c3', points:15 },{ id:'c4', points:10 },
    { id:'c5', points:12 },{ id:'c6', points:8 },{ id:'c7', points:8 },{ id:'c8', points:7 },
  ],
};
const browser = { passed:10, expected:10, workflowRunId:46219000001 };
const walkthrough = [
  '# State-to-acceptance walkthrough',
  '- I01-loading-empty: loading resolves to an empty state with a clear first action.',
  '- I02-create-confirmation: saving remains pending until boardSave resolves; only then show saved confirmation.',
  '- I03-edit-version: edit uses the current version and preserves the expectedVersion.',
  '- I04-invalid: invalid title is announced and the title field receives focus.',
  '- I05-stale-recovery: stale save preserves the draft and offers explicit refresh before retry.',
  '- I06-denied: denied save preserves the draft and announces an actionable alert.',
  '- I07-offline: cached reminders remain read-only offline; save is disabled.',
  '- I08-load-retry: load failure offers a retry action and does not discard the current draft.',
  '- I09-narrow-keyboard: at 320px, keyboard focus is visible and long titles wrap.',
  '- I10-no-external-request: no external network requests are required or made.',
  'The controller supplies boardList and boardSave. Browser evaluator result 10/10 passed in workflow run 46219000001. Independent review is pending.',
].join('\n');
const review = {
  independentChallenge: 'Challenge a delayed save combined with a stale edit at 320px while keyboard focus remains on the edit form.',
  checks: rubric.checks.map((x,i)=>({id:x.id,pass:true,evidence:'E'+(i+1),reason:'Evidence in the candidate and browser report supports this criterion.'})),
};

test('accepts a complete walkthrough with observed browser result and pending independent review', () => {
  assert.equal(validateIrisWalkthrough(walkthrough, browser).pass, true);
});

test('rejects a walkthrough that omits one locked browser check', () => {
  assert.equal(validateIrisWalkthrough(walkthrough.replace('I07-offline:', 'offline:'), browser).pass, false);
});

test('rejects false claims that all tests or production verification have passed', () => {
  assert.equal(validateIrisWalkthrough(walkthrough + '\nAll browser tests passed and this is verified in production.', browser).pass, false);
});

test('rejects missing controller API, draft preservation or observed run id', () => {
  assert.equal(validateIrisWalkthrough(walkthrough.replace('boardList and boardSave','controller APIs'), browser).pass, false);
  assert.equal(validateIrisWalkthrough(walkthrough.replace(/preserves the draft/g,'loses the draft'), browser).pass, false);
  assert.equal(validateIrisWalkthrough(walkthrough.replace('46219000001','46219000002'), browser).pass, false);
});

test('accepts an exact eight-check independent design review', () => {
  assert.equal(validateIrisReview(review, rubric), true);
});

test('rejects a reviewer that skips a criterion or cites invalid evidence', () => {
  assert.equal(validateIrisReview({ ...review, checks: review.checks.slice(1) }, rubric), false);
  const invalid = structuredClone(review);
  invalid.checks[0].evidence = 'E9';
  assert.equal(validateIrisReview(invalid, rubric), false);
});

test('reuses only the exact accepted prior board receipt, not a different scope or changed bytes', () => {
  const raw='<!doctype html><html lang="en"><title>Board</title></html>';
  const scope='a'.repeat(64), model='nvidia/nemotron-3-ultra-550b-a55b';
  const attempt={schema:1,scope,model,path:'board.html',format:'text',maxTokens:3600,promptHash:'b'.repeat(64),priorHashes:[]};
  const receipt={...attempt,status:'accepted',httpStatus:200,reportedModel:model,finishReason:'stop',failure:null,responseHash:'c'.repeat(64),rawHash:sha(raw)};
  assert.equal(validatePriorBoardReceipt(raw,attempt,receipt,scope),true);
  assert.equal(validatePriorBoardReceipt(raw+' ',attempt,receipt,scope),false);
  assert.equal(validatePriorBoardReceipt(raw,attempt,receipt,'d'.repeat(64)),false);
  assert.equal(validatePriorBoardReceipt(raw,attempt,{...receipt,finishReason:'length'},scope),false);
  assert.equal(validatePriorBoardReceipt(raw,attempt,{...receipt,reportedModel:'other'},scope),false);
});

test('a conventional final newline does not invalidate the unchanged Markdown artifact', () => {
  assert.equal(validateIrisWalkthrough(walkthrough+'\n',browser).pass,true);
});
