import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDocument } from 'yaml';
import { toolForBranch, validateToolBranchName, auditBranchInventory, classifyBranchDisposition, renderBranchRegisterMarkdown, runBranchPolicy } from '../scripts/branch-policy.mjs';

test('branch naming is descriptive only; any valid GitHub branch name is accepted', () => {
  assert.equal(toolForBranch('Gemini-cross-repo-policy')?.id, 'Gemini');
  assert.equal(toolForBranch('chatgpt-durable-recovery')?.id, 'chatgpt');
  assert.equal(toolForBranch('Claude-fix-auth')?.id, 'Claude');
  assert.equal(toolForBranch('main'), null);
  assert.equal(validateToolBranchName('gemini/lowercase').valid, true);
  assert.equal(validateToolBranchName('ChatGPT/Coach-Plus-Product-QA-20261202').valid, true);
  assert.equal(validateToolBranchName('workstream-c-any-purpose').valid, true);
  assert.equal(validateToolBranchName('').valid, false);
});

test('branch inventory has no artificial per-tool count cap', () => {
  const branches = ['main', ...Array.from({ length: 20 }, (_, i) => `chatgpt-parallel-${i}`), 'gemini/studio-audit-remediation', 'feature/any-name'];
  const audit = auditBranchInventory(branches);
  assert.equal(audit.ok, true);
  assert.equal(audit.totalBranches, 23);
  assert.equal(audit.byTool.chatgpt.length, 20);
  assert.equal(audit.byTool.Gemini.length, 1);
  assert.equal(audit.limit, null);
  assert.equal(audit.remainingSlots, null);
  assert.deepEqual(audit.violations, []);
  assert.deepEqual(audit.invalidNames, []);
});

test('branch disposition still protects default branches, open PRs and unmerged work', () => {
  assert.equal(classifyBranchDisposition({ protectedDefault: true }), 'DEFAULT_OR_PROTECTED');
  assert.equal(classifyBranchDisposition({ aheadBy: 5, behindBy: 0, openPrs: [297] }), 'BLOCKED_OPEN_PR');
  assert.equal(classifyBranchDisposition({ aheadBy: 1, behindBy: 6, openPrs: [] }), 'RETAIN_DIVERGED_UNIQUE_WORK');
  assert.equal(classifyBranchDisposition({ aheadBy: 2, behindBy: 0, openPrs: [] }), 'RETAIN_UNMERGED_AHEAD');
  assert.equal(classifyBranchDisposition({ aheadBy: 0, behindBy: 75, openPrs: [] }), 'MERGED_RETIREMENT_CANDIDATE');
});

test('branch register reports unrestricted names and counts without calling branches safe to delete', () => {
  const md = renderBranchRegisterMarkdown({
    generatedAt: '2026-12-04T00:00:00Z',
    repositories: [{ repository: 'appsworld2027/ai-org-studio', branches: [
      { branch: 'main', headSha: '301c398', protectedDefault: true },
      { branch: 'gemini/studio-audit-remediation', parent: 'main', headSha: '40654e4', aheadBy: 1, behindBy: 0, openPrs: [93] },
    ] }],
  });
  assert.match(md, /no tool-specific branch naming convention or per-tool branch cap/i);
  assert.match(md, /gemini\/studio-audit-remediation/);
  assert.match(md, /unrestricted/);
  assert.match(md, /BLOCKED_OPEN_PR/);
});

test('runBranchPolicy inventories more than three branches and does not reject naming styles', async () => {
  let page = 0;
  const fakeFetch = async () => {
    page += 1;
    const rows = page === 1
      ? Array.from({ length: 100 }, (_, i) => ({ name: `agent/${i}` }))
      : [{ name: 'gemini/studio-audit-remediation' }, { name: 'ChatGPT/Coach-Plus-Product-QA-20261202' }];
    return { ok: true, json: async () => rows };
  };
  const result = await runBranchPolicy({
    GITHUB_REPOSITORY: 'appsworld2027/parent-plus-ai-org',
    GITHUB_TOKEN: 'test-token',
    POLICY_CURRENT_BRANCH: 'gemini/studio-audit-remediation',
  }, fakeFetch);
  assert.equal(page, 2);
  assert.equal(result.ok, true);
  assert.equal(result.totalBranches, 102);
});

test('reusable and caller branch workflows only inventory refs; they do not define a branch cap', () => {
  const reusable = parseDocument(readFileSync(new URL('../.github/workflows/reusable-branch-policy.yml', import.meta.url), 'utf8')).toJS();
  assert.ok(reusable.on.workflow_call);
  assert.deepEqual(reusable.permissions, { contents: 'read' });
  assert.equal(reusable.jobs['branch-policy'].steps[0].with.repository, 'appsworld2027/parent-plus-ai-org');
  assert.equal(reusable.on.workflow_call.inputs.max_branches_per_tool, undefined);
  const caller = parseDocument(readFileSync(new URL('../.github/workflows/branch-policy.yml', import.meta.url), 'utf8')).toJS();
  assert.equal(caller.jobs['branch-policy'].uses, './.github/workflows/reusable-branch-policy.yml');
  assert.deepEqual(caller.permissions, { contents: 'read' });
  assert.equal(caller.jobs['branch-policy'].with.max_branches_per_tool, undefined);
});