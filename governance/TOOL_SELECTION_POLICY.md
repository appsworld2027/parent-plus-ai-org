# Tool Selection Policy — MCP First

**Status:** Active operating standard  
**Applies to:** ChatGPT assistants, AI Org agents, reviewers, operators and authorized integrations across the AI Org programme.  
**Precedence:** This policy implements the Founder Operating Charter and AGENTS.md. It does not grant additional permissions or bypass owner, platform, security, release or human-approval controls.

## 1. Default order

1. **MCP / connected app actions.** Use the structured connector for the target system whenever it supports the requested read or mutation. Examples include GitHub repository files, issues, pull requests, branches, checks and merges; Vercel projects, deployments, settings and logs; and connected workspace data.
2. **Direct API or deterministic CLI.** Use only when the connector lacks the required operation, the credential is already available through an approved integration, and the action is authorized. Do not copy secrets into chat, source files, logs or artifacts.
3. **Built-in browser.** Prefer ChatGPT's built-in browser for web research, page inspection, reading visible content and UI interaction when the current chat surface exposes the required interaction capability.
4. **Authorized interactive browser integration.** Use only when the built-in browser is read-only or lacks the required interaction, and the remaining operation genuinely requires a UI: visual/DOM validation, clicking controls, file pickers, OAuth or an app with no suitable API/connector.

A website URL is not, by itself, a reason to use a browser. If an MCP action can perform and verify the operation, use it instead.

## 2. Capability-aware browser selection

Browser capabilities differ by ChatGPT surface and session. Before choosing a browser route, inspect the tools actually exposed in the current session.

- If the built-in browser exposes navigation and interaction, use it for browser work.
- If it exposes only tab listing and page-context reading, treat it as read-only; do not claim it can click, type, submit or delete.
- Use BrowserPair or another explicitly authorized interactive integration only as a fallback for UI-only actions.
- Never switch to Codex or ChatGPT Work where the founder has prohibited those environments.

## 3. Mutations and evidence

- Read the target's current state before writing.
- Use exact IDs, refs, commit SHAs and expected-head/lease guards wherever available.
- Batch independent reads; avoid redundant repository-wide reads and unbounded retries.
- After a write, read back the target and verify the postcondition.
- For GitHub work, inspect the actual diff, checks, required reviews, intended parent and merge result. A green feature-branch run or open PR is not completion.
- For Vercel work, distinguish configuration, deployment creation, deployment readiness, access protection and production promotion. Never infer one from another.
- Use synthetic data for qualification; never send production/customer/child data or secrets to hosted model providers.

## 4. Platform confirmation and destructive actions

Some tools impose an additional confirmation step for destructive or high-impact UI actions. That step is separate from a founder's general authorization in conversation.

- Complete the confirmation only through the platform's designated approval control.
- Never self-approve, simulate a founder click, replay an action while its effect is uncertain, or bypass the confirmation with another interface.
- If no supported connector/API operation exists and the platform confirmation remains pending, continue unaffected work and report the exact blocker. Do not claim the mutation succeeded.

## 5. Practical examples

| Task | Preferred route | Browser fallback |
|---|---|---|
| Read GitHub issue, inspect PR diff, list branches, check CI | GitHub MCP | GitHub UI only if connector cannot expose needed context |
| Create issue/comment, commit file, open PR, merge when gates pass | GitHub MCP | UI only if the write action is unavailable through MCP |
| Delete branch | Dedicated branch-delete connector/API if available | Interactive browser if no supported structured delete action exists; respect platform confirmation |
| Inspect Vercel project/deployment/settings | Vercel MCP | Browser for visual-only settings or missing connector coverage |
| Test responsive layout, menus, dialogs, file upload | Browser with interaction | Authorized interactive browser integration if built-in browser is read-only |
| Search web documentation | Built-in browser/search | Interactive browser only for content unavailable to search |

## 6. Current-session capability note

The ChatGPT Browser connector exposed in this session supports listing open tabs and reading tab context, but not browser navigation, clicking or typing. GitHub and Vercel MCP actions are available for many structured operations. Therefore this session uses MCP for repository/project work and uses interactive browser control only where a UI-only action is required. This is a capability statement for the inspected session, not a claim that every ChatGPT surface has identical browser tools.
