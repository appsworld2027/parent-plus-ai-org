import test from 'node:test';
import assert from 'node:assert/strict';
import { validateIrisWalkthrough, validateIrisReview } from './q013-iris-runner-v2.mjs';

const rubric = {
  checks: [
    { id:'c1', points:22 },{ id:'c2', points:18 },{ id:'c3', points:15 },{ id:'c4', points:10 },
    { id:'c5', points:12 },{ id:'c6', points:8 },{ id:'c7', points:8 },{ id:'c8', points:7 },
  ],
};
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
  'The controller supplies boardList and boardSave. Browser tests and independent review are pending/not run at authoring time.',
].join('\n');
const review = {
  independentChallenge: 'Challenge a delayed save combined with a stale edit at 320px while keyboard focus remains on the edit form.',
  checks: rubric.checks.map((x,i)=>({id:x.id,pass:true,evidence:'E'+(i+1),reason:'Evidence in the candidate and browser report supports this criterion.'})),
};

test('accepts a complete honest state-to-acceptance walkthrough', () => {
  assert.equal(validateIrisWalkthrough(walkthrough).pass, true);
});

test('rejects a walkthrough that omits one locked browser check', () => {
  assert.equal(validateIrisWalkthrough(walkthrough.replace('I07-offline:', 'offline:')).pass, false);
});

test('rejects false claims that tests have already passed', () => {
  assert.equal(validateIrisWalkthrough(walkthrough + '\nAll browser tests passed.').pass, false);
});

test('rejects missing controller API and draft preservation explanation', () => {
  const broken = walkthrough.replace('boardList and boardSave','controller APIs')
    .replace(/preserves the draft/g,'loses the draft');
  assert.equal(validateIrisWalkthrough(broken).pass, false);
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
