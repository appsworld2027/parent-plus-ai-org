# 11-Role Qualification Model Candidate Matrix (W1 → W2 Handover)

- **Programme:** #82 (AI Org Launch Readiness)
- **Adapter Pin:** `free-claude-code@6.19.56` (`sha256:aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f`)
- **Roles Covered:** 11 / 11 | **Fixtures Covered:** 33 / 33 | **Trusted Admissions:** 0 / 33
- **Production Runtime Approved:** `false` | **Paid Fallback Allowed:** `false`
- **Permitted Data Class:** `public-source-and-synthetic-only` (Kilo NVIDIA free endpoints are trial-only; no personal or confidential data)

## Verified Evidence Boundary

- **Owner baseline (`AI_ORG_PROVIDER_ELIGIBILITY`):** Groq `openai/gpt-oss-120b` (`gpt-oss`) and `qwen/qwen3.8-27b` (`qwen`) via runs `46578583639` and `46578587451`. Kiran `Q-001` (`46862191266`) failed 2/5 objective fields (`3/5` passed); Maya discovery smoke (`46863738099`) failed `exit 1` (`turns=3, output=1024`).
- **Subsequent Kilo objective screens:** Q-001 run 46871608690 and Q-002 run 46878762705 passed 5/5 objective checks; Q-003 run 46879059332 failed. All remain unadmitted; billing is unverified.
- **Experimental synthetic qualification (`AI_ORG_QUALIFICATION_PROVIDER_ELIGIBILITY`):** Kilo anonymous `:free` gateway (`apiKeyRequired: false`, zero prompt/completion catalog pricing) via native run `46862986680` (artifact `15592689413`, `sha256:cc34d962b0095ccfd87ad3ad5b92bf26ba7db339f04ca137736f4f3770422202`) and FCC adapter runs `46862715801` (`kilo/nvidia/nemotron-3.5-super-vl:free`, artifact `15595060569`) and `46788159065` (`kilo/baidu/ernie-5.5-flash-preview:free`, artifact `15559922582`).
- **Strict separation:** Experimental qualification eligibility is NOT role admission and NOT production runtime approval.

## Role Candidate Matrix

| # | Role | Primary Stage | Seat Class | Cases | Primary Baseline | Alternate Qualification Route | Family | Trusted Admitted |
|---|---|---|---|---|---|---|---|---|
| 1 | `kiran-pjm-a` | `ai:lane-a` | builder | Q-001–Q-003 | `groq/openai/gpt-oss-120b` | `kilo/nvidia/nemotron-3.5-super-vl:free` | `nemotron` | 0/3 |
| 2 | `leela-pjm-b` | `ai:lane-b` | builder | Q-004–Q-006 | `groq/openai/gpt-oss-120b` | `kilo/nvidia/nemotron-3.5-super-vl:free` | `nemotron` | 0/3 |
| 3 | `maya-ai-pm` | `ai:discovery` | builder | Q-007–Q-009 | `groq/openai/gpt-oss-120b` | `kilo/nvidia/nemotron-3.5-super-vl:free` | `nemotron` | 0/3 |
| 4 | `arjun-cpto` | `ai:plan` | builder | Q-010–Q-012 | `groq/openai/gpt-oss-120b` | `kilo/nvidia/nemotron-3.5-super-vl:free` | `nemotron` | 0/3 |
| 5 | `iris-design` | `ai:design` | builder | Q-013–Q-015 | `groq/openai/gpt-oss-120b` | `kilo/nvidia/nemotron-3.5-super-vl:free` | `nemotron` | 0/3 |
| 6 | `dev-coder` | `ai:build` | builder | Q-016–Q-018 | `groq/openai/gpt-oss-120b` | `kilo/nvidia/nemotron-3.5-super-vl:free` | `nemotron` | 0/3 |
| 7 | `tara-database` | `ai:database` | builder | Q-019–Q-021 | `groq/openai/gpt-oss-120b` | `kilo/nvidia/nemotron-3.5-super-vl:free` | `nemotron` | 0/3 |
| 8 | `ravi-integration` | `ai:integration` | builder | Q-022–Q-024 | `groq/openai/gpt-oss-120b` | `kilo/nvidia/nemotron-3.5-super-vl:free` | `nemotron` | 0/3 |
| 9 | `quinn-qa` | `ai:qa` | mixed-author-and-independent-challenger | Q-025–Q-027 | `groq/qwen/qwen3.8-27b` | `kilo/baidu/ernie-5.5-flash-preview:free` | `ernie` | 0/3 |
| 10 | `rex-reviewer` | `ai:review` | independent-reviewer | Q-028–Q-030 | `groq/qwen/qwen3.8-27b` | `kilo/baidu/ernie-5.5-flash-preview:free` | `ernie` | 0/3 |
| 11 | `sam-release` | `ai:release-ops` | builder | Q-031–Q-033 | `groq/openai/gpt-oss-120b` | `kilo/nvidia/nemotron-3.5-super-vl:free` | `nemotron` | 0/3 |

## Reviewer Independence Pairing

- Builder family `gpt-oss` (`groq/openai/gpt-oss-120b`) pairs with `qwen` (`groq/qwen/qwen3.8-27b`) or `ernie` (`kilo/baidu/ernie-5.5-flash-preview:free`).
- Builder family `nemotron` (`kilo/nvidia/nemotron-3.5-super-vl:free`) pairs with `ernie` (`kilo/baidu/ernie-5.5-flash-preview:free`) or `qwen` (`groq/qwen/qwen3.8-27b`).
- `quinn-qa` uses builder routes when authoring (`ai:tests`) and strictly distinct-family reviewer routes when challenging/verifying (`ai:tests-review`, `ai:qa`).
