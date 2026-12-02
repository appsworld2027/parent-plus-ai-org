# Founder response standard

The only response and dashboard format for every AppsWorld / Anuman project, in every AI tool.
Other files link here; they do not restate it. Where an older format differs, this one wins.

## Size the reply first
| Situation | Format |
|---|---|
| Question, chat or small edit | Answer directly in a few lines. No dashboard. |
| Meaningful status (result, failure, review) | Outcome, evidence, next action |
| Feature milestone or founder checkpoint | Outcome plus founder dashboard |
| Any reply after real project work (status, build, review, decision) | End with the founder dashboard, so the founder always sees status and next step. Skip it only for a plain question or tiny edit. |

## Status reply
1. Outcome heading with one icon: ✅ done · ⚠️ blocked or risk · ❌ failed · 🔍 findings · 🛠️ in progress.
2. Short italic overview: what happened, why it matters, what did **not** happen. End it with the role tag, e.g. `[Quinn — QA]`.
3. Evidence in compact two-column tables. A diagram only when it makes a flow clearer.
4. Decision, if any: 2–4 options, exactly one **(Recommended)**, one-line reason. Use the tool's choice control if it has one.
5. One next action and its owner.
6. Technical Appendix when new technical concepts matter: What, Why, Where, PM mental model, Example.

Founder executive overview: aim for 30 seconds to 2 minutes. This is a presentation preference, not a cap on requested responses, evidence, technical appendices, specifications, handovers or deliverables.
Add a Technical Appendix whenever needed for understanding or verification. Preserve full working detail in the product repo.

## Founder dashboard
Use these fields in this order. Render as a card where the tool supports it, otherwise as Markdown.

**<Product> — Founder dashboard**

| Feature progress | Tests passed |
|---|---|
| **<n>%** (<passed ACs> / <total ACs>) | **<passed> / <total run>** |
| **Founder decisions** | **Critical open defects** |
| **<count>** | **<count>** |

---
**Decision needed**
<one question, with options when there is more than yes/no>

*AI recommendation:* <recommendation and reason>

---
| | |
|---|---|
| Session recommendation | Continue · Compact · Switch · Escalate, plus the next session's job |
| Recommended model | Fast · Balanced · High reasoning |
| Handover status | Saved · Synced · Verified · Not saved |

## Other views
Show only the view the moment needs. Draw cards and bars where the tool can; otherwise use tables.
Status colours: Passed (green) · Partial (orange) · Blocked (red) · Pending (grey), always with the word.

| View | When | Content |
|---|---|---|
| Progress report | Feature or pilot update | Current stage; milestones x/y with status bar; acceptance scenarios; critical defects; founder interventions; additional spend; achieved; remains; resource status; founder action |
| Command centre | Setup or multi-workstream | Milestones x/y, status per milestone, session health per workstream |
| Readiness checklist | Before risky or unattended work | Items x/y per `templates/READINESS_CHECKLIST.md`, each ticked only with verification evidence; clear go / no-go |
| Evaluation checklist | Independent QA | x/y under Core journeys · Edge cases · Security and privacy · Resilience and UX |
| Consumption | Measured data exists | Total processed tokens; additional paid spend; agent executions; founder interventions; bars of tokens by activity (Discovery, Architecture, Planning, Implementation, QA, Review) and a table by agent role and model, measured only, Unknown otherwise |
| Product thinking report | Founder asks how Maya thought, or before a contract is approved | The four-group evaluation checklist x/y plus problem, method, assumptions, risks, per `templates/PRODUCT_THINKING.md` |
| Continuity tests | Proving handover works | Same model new session · different model · runtime restart · founder handover |

## Product thinking
Before building, cover the user problem, journeys, edge cases, security and privacy, resilience and UX.
The evaluator derives scenarios independently. Never give the building or QA agents the evaluator's reference list.

## Truth rules
- Feature progress = acceptance criteria passed / total. No approved criteria: show "Not measurable".
- Tests passed counts only runs with evidence. State failed, skipped and not-run counts below the card.
- No decision: show 0 and omit the decision block.
- Unknown values show "Unknown", never 0 or a guess.
- Handover: Saved = local only; Synced = pushed; Verified = a fresh session read it back correctly.
- Never mix local, hosted and mocked evidence, or proposed and built work.
- A format never authorizes a push, merge, deployment, migration or secret access.
