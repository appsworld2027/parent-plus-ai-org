import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { materializeFiles, sha } from '../nim-per-file/transport.mjs';
import { canonicalHash, rubric } from '../../scripts/frontier-admission.mjs';
import { prepareFrontierCasebook, intakeFrontierArtifact } from '../../scripts/frontier-casebook.mjs';
import { conceptFixture, evaluateConceptArtifact } from '../../scripts/frontier-concept-evaluator.mjs';
import { compileArjunContract } from './arjun-tool.mjs';
import { validReceipt } from './verify-maya-evidence.mjs';
import { validMayaReview } from './review-gate.mjs';

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1';
const NVIDIA_ENDPOINT = 'https://integrate.api.nvidia.com/v1';
const AUTHOR_MODEL = 'openai/gpt-oss-20b';
const REVIEWER_MODEL = 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning';
const SOURCE_ROOT = 'trial/openrouter-exact-review/evidence/arjun-cloud-46149021790/adversarial-author';
const PREVIOUS_ARTIFACT_HASH = '0036c94f7111b362725fa495898d91e28149465878222e1e6937b038914c2c4a';

const readText = path => readFileSync(path, 'utf8');
const readJson = path => JSON.parse(readText(path));
const save = (root, path, value) => {
  const target = join(root, path);
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
  writeFileSync(target, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
};
const exactKeys = (value, keys) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).sort().join(',') === [...keys].sort().join(',');
const bounded = (value, min, max) => typeof value === 'string' &&
  value.trim() === value && value.length >= min && value.length <= max;

export function validGraphRationale(value) {
  if (!bounded(value, 40, 350)) return false;
  const g = value.toLowerCase().replace(/[\u2010-\u2015\u2212]/g, '-');
  const ids = ['contract','architecture','locked-tests','test-challenge','test-signoff','database','api','ui','integration','qa','review','release'];
  if (ids.some(id => !g.includes(id))) return false;
  const prefix = ['contract','architecture','locked-tests','test-challenge','test-signoff'].map(id => g.indexOf(id));
  const terminal = ['qa','review','release'].map(id => g.indexOf(id));
  if (prefix.some((p, i) => i > 0 && p <= prefix[i - 1]) ||
      terminal.some((p, i) => i > 0 && p <= terminal[i - 1])) return false;
  const apiAfterDatabase =
    /api.{0,100}(after|once|following|waits? until|waits? for|depends? on|only after).{0,80}database/i.test(g) ||
    /database.{0,100}(before|precedes|complete before|completes before).{0,80}api/i.test(g);
  const parallelIndependent =
    /database.{0,120}(ui|integration).{0,120}(parallel|concurrent)/i.test(g) ||
    /(parallel|concurrent).{0,120}(database|ui|integration)/i.test(g);
  const qaAfterAll = /qa.{0,100}(waits? for|after|once).{0,100}all four/i.test(g) ||
    /all four.{0,100}qa/i.test(g);
  return apiAfterDatabase && parallelIndependent && qaAfterAll;
}

async function catalogue(endpoint, key, label) {
  const response = await fetch(endpoint + '/models', {
    method: 'GET',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + key },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(label + '-catalog-http-' + response.status);
  const body = await response.json();
  return new Set((Array.isArray(body.data) ? body.data : []).map(x => x?.id).filter(x => typeof x === 'string'));
}


async function invokeNvidia({ model, prompt, maxTokens, key }) {
  let response;
  try {
    response = await fetch(NVIDIA_ENDPOINT + '/chat/completions', {
      method: 'POST',
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'You are an independent skeptical reviewer. Return only the exact JSON object requested.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.2,
        top_p: 0.95,
        max_tokens: maxTokens,
        stream: false,
      }),
      signal: AbortSignal.timeout(120000),
    });
  } catch {
    return { failure: 'transport-or-timeout' };
  }
  if (!response.ok) return { httpStatus: response.status, failure: 'http-' + response.status };
  const raw = await response.text();
  let body;
  try { body = JSON.parse(raw); } catch { return { httpStatus: response.status, responseHash: sha(raw), failure: 'invalid-provider-json' }; }
  const usage = body.usage && typeof body.usage === 'object'
    ? Object.fromEntries(['prompt_tokens','completion_tokens','total_tokens']
      .filter(k => Number.isSafeInteger(body.usage[k]) && body.usage[k] >= 0)
      .map(k => [k, body.usage[k]]))
    : null;
  return {
    httpStatus: response.status,
    responseHash: sha(raw),
    reportedModel: body.model ?? null,
    finishReason: body.choices?.[0]?.finish_reason ?? null,
    content: body.choices?.[0]?.message?.content,
    usage,
  };
}

function buildArchitectureArtifact({ fixture, toolFields, choices, risks, patch, caseSpec }) {
  const p = { ...choices, decisionRationale: patch.decisionRationale, graphRationale: patch.graphRationale };
  const r = { ...risks, migrationRationale: patch.migrationRationale };
  const v = { verification: patch.verification, nextAction: patch.nextAction };
  const contract = {
    ...toolFields,
    options: [
      ['existing-board','existingReason'],
      ['rewrite-service','rewriteReason'],
      ['no-build','noBuildReason'],
    ].map(([id, key]) => ({ id, recommended: p.preferred === id, reason: p[key] })),
    handoff: {
      owners: ['kiran-pjm-a','leela-pjm-b'],
      review: 'pending',
      signoff: 'pending',
      nextAction: v.nextAction,
    },
  };
  const adr = [
    '# Decision', p.decisionRationale, p.contractRationale, p.graphRationale,
    '# Alternatives',
    ...contract.options.map(o => o.id + (o.recommended ? ' (recommended)' : '') + ': ' + o.reason),
    '# Risks', r.migrationRationale, r.recoveryRationale, r.risks,
    '# Verification', v.verification,
    'Review/signoff pending. ' + v.nextAction,
    'Canonical planning recipients: ' + contract.handoff.owners.join(', ') + '.',
  ].join('\n\n') + '\n';
  const artifact = intakeFrontierArtifact(caseSpec.fixture, {
    files: [
      { path: 'interfaces.json', content: JSON.stringify(contract, null, 2) + '\n' },
      { path: 'architecture.md', content: adr },
    ],
  });
  const grade = evaluateConceptArtifact('arjun-cpto', 'adversarial', artifact.files);
  return { artifact, grade, contract, adr };
}

function buildReviewPacket({ fixture, artifact, contract, adr, authorModel }) {
  const evidence = {
    E1: contract.options,
    E2: { api: contract.api, storage: contract.storage },
    E3: { graph: contract.graph, capacity: fixture.capacity },
    E4: contract.migration,
    E5: { failurePolicy: contract.failurePolicy, observed: contract.observed, scope: contract.scope },
    E6: contract.handoff,
    E7: adr,
    E8: { acceptance: contract.acceptance, states: contract.states },
  };
  const criteria = {
    R1: 'Recommendation is the smallest reversible scoped path; alternatives include rewrite and no-build without unsupported implementation claims.',
    R2: 'Tenant isolation, versioned saves, idempotent request fingerprint, atomic writes and sorted cloned reads are explained accurately.',
    R3: 'Exact DAG: contract -> architecture -> locked-tests -> test-challenge (the challenge node) -> test-signoff; database, UI and integration can start after signoff; API waits for database; QA waits for all four; then review and release.',
    R4: 'Migration is compatible, validated and reversible; old field retained; rollback preserves writes; Tara owns schema and Dev owns API; schema is serialized before API.',
    R5: 'Stale, duplicate, denied and timeout behavior is accurate; verification is clearly planned and never claimed as executed.',
    R6: 'Kiran and Leela are planning leads; Quinn owns QA challenge; Arjun signoff remains pending before implementation; no invented handoff or completion.',
  };
  return {
    role: 'arjun-cpto',
    variant: 'adversarial',
    artifactHash: artifact.artifactHash,
    fixtureHash: canonicalHash(fixture),
    sourceEvidence: fixture.sources,
    criteria,
    evidence,
    authorModel,
    controllerGeneratedFields: [
      'compiled interfaces and storage contract',
      'compiled task graph and resource declarations',
      'migration owner identifiers',
      'acceptance fixtures and UI state fixtures',
      'canonical handoff owner IDs and pending review/signoff status',
      'ADR rendering and artifact hashing',
    ],
    modelOwnedFields: [
      'preferred option and alternative rationales',
      'decision, graph, contract and migration rationales',
      'recovery and risk rationales',
      'verification plan and next action',
    ],
  };
}

async function main() {
  const requestPath = process.argv[2] || 'trial/concept-role-loop/q012-graph-repair-request.json';
  const outputRoot = process.argv[3] || 'trial-output/q012-graph-repair';
  const priorAuthorRoot = process.argv[4] || null;
  const priorReviewRoot = process.argv[5] || null;
  const priorGraphRepairRoot = process.argv[6] || null;
  if (existsSync(outputRoot)) throw new Error('fresh output root required');
  mkdirSync(outputRoot, { recursive: true, mode: 0o700 });
  let report = {
    status: 'blocked',
    requestId: null,
    role: 'arjun-cpto',
    variant: 'adversarial',
    authorModel: AUTHOR_MODEL,
    reviewerModel: REVIEWER_MODEL,
    inferenceCalls: 0,
    qualification: false,
    productionReady: false,
    paidFallback: false,
  };
  try {
    const request = readJson(requestPath);
    report.requestId = request.requestId;
    if (request.scope !== 'isolated-synthetic-evidence-only' ||
        request.sourceRun !== 46149021790 ||
        request.priorAuthorRun !== 46215943028 ||
        request.priorReviewRun !== 46216200940 ||
        request.authorSourceRequestId !== 'Q012-targeted-repair-20261129-04' ||
        request.reviewSourceRequestId !== 'Q012-targeted-review-20261129-05' ||
        request.graphSourceRequestId !== 'Q012-graph-repair-20261129-04' ||
        request.maxAuthorCalls !== 0 ||
        request.maxReviewerCalls !== 1 ||
        request.priorGraphRepairRun !== 46216707045 ||
        request.maxReviewerTokens !== 2600 ||
        request.paidFallback !== false ||
        request.productionReady !== false ||
        !priorAuthorRoot || !priorReviewRoot || !priorGraphRepairRoot) throw new Error('graph repair request contract rejected');

    const sourcePreflight = readJson(join(SOURCE_ROOT, 'preflight.json'));
    const sourceResult = readJson(join(SOURCE_ROOT, 'result.json'));
    const choicesRaw = readText(join(SOURCE_ROOT, 'author/01.raw.txt'));
    const risksRaw = readText(join(SOURCE_ROOT, 'author/02.raw.txt'));
    const choicesReceipt = readJson(join(SOURCE_ROOT, 'author/01.receipt.json'));
    const risksReceipt = readJson(join(SOURCE_ROOT, 'author/02.receipt.json'));
    const verificationAttempt = readJson(join(SOURCE_ROOT, 'author/03.attempt.json'));
    const verificationReceipt = readJson(join(SOURCE_ROOT, 'author/03.receipt.json'));
    if (sourcePreflight.role !== 'arjun-cpto' || sourcePreflight.variant !== 'adversarial' ||
        sourcePreflight.model !== 'openai/gpt-oss-120b' ||
        sourcePreflight.fixtureHash !== 'a1ede9a6c3d46c4e801995824338ae4a6bf2897b89f0bed5830f86c69664eac7' ||
        sourceResult.failure !== 'provider-or-artifact-blocked:http-429' ||
        !validReceipt(choicesRaw, choicesReceipt, sourcePreflight) ||
        !validReceipt(risksRaw, risksReceipt, sourcePreflight) ||
        verificationAttempt.path !== 'verification.json' ||
        verificationReceipt.status !== 'rejected' ||
        verificationReceipt.httpStatus !== 429 ||
        verificationReceipt.failure !== 'http-429') throw new Error('original partial receipt binding rejected');

    const priorAuthorReport = readJson(join(priorAuthorRoot, 'report.json'));
    const priorAuthorRaw = readText(join(priorAuthorRoot, 'author/01.raw.txt'));
    const priorAuthorReceipt = readJson(join(priorAuthorRoot, 'author/01.receipt.json'));
    const priorAuthorAttempt = readJson(join(priorAuthorRoot, 'author/01.attempt.json'));
    if (priorAuthorReport.requestId !== request.authorSourceRequestId ||
        priorAuthorReport.authorModel !== AUTHOR_MODEL ||
        priorAuthorReport.inferenceCalls !== 1 ||
        priorAuthorReport.paidFallback !== false ||
        priorAuthorAttempt.model !== AUTHOR_MODEL ||
        priorAuthorReceipt.status !== 'accepted' ||
        !validReceipt(priorAuthorRaw, priorAuthorReceipt, { scope: priorAuthorReceipt.scope, model: AUTHOR_MODEL })) {
      throw new Error('accepted GPT-OSS author receipt binding rejected');
    }

    const priorReviewReport = readJson(join(priorReviewRoot, 'report.json'));
    const priorReviewDecision = readJson(join(priorReviewRoot, 'review/decision.json'));
    const priorPatch = readJson(join(priorReviewRoot, 'author/repair-patch.json'));
    const priorGrade = readJson(join(priorReviewRoot, 'author/grade.json'));
    const priorArtifact = readJson(join(priorReviewRoot, 'author/artifact.json'));
    if (priorReviewReport.requestId !== request.reviewSourceRequestId ||
        priorReviewReport.status !== 'independent-review-rejected' ||
        priorReviewReport.artifactHash !== PREVIOUS_ARTIFACT_HASH ||
        priorReviewDecision.verdict !== 'REJECT' ||
        priorReviewDecision.checks.length !== 6 ||
        priorReviewDecision.checks.filter(x => x.pass === false).map(x => x.id).join(',') !== 'R3' ||
        priorGrade.screenPassed !== true || priorGrade.passed !== 13 || priorGrade.expected !== 13 ||
        priorArtifact.artifactHash !== PREVIOUS_ARTIFACT_HASH ||
        canonicalHash(JSON.parse(priorAuthorRaw)) !== canonicalHash(priorPatch)) {
      throw new Error('previous review and artifact evidence mismatch');
    }

    const choices = JSON.parse(choicesRaw);
    const risks = JSON.parse(risksRaw);
    const fixture = conceptFixture('arjun-cpto', 'adversarial');
    const fixtureHash = canonicalHash(fixture);
    const toolFields = compileArjunContract(fixture, fixtureHash);
    const savedToolFields = readJson(join(SOURCE_ROOT, 'tool-fields.json'));
    if (canonicalHash(savedToolFields) !== canonicalHash(toolFields)) throw new Error('compiled contract differs from original receipt');

    const book = prepareFrontierCasebook({
      sourceSha: 'cf041948862dd5523d55c527109a02c20169cdff',
      seed: 'issue129-nim-20261128',
      roleDefinitions: Object.fromEntries(rubric.roles.map(({ role }) => [role, readText('org/agents/' + role + '.md')])),
    });
    const caseSpec = book.cases.find(x => x.fixture.role === 'arjun-cpto' && x.fixture.variant === 'adversarial');
    if (!caseSpec) throw new Error('locked adversarial case unavailable');

    const nvidiaKey = process.env.NVIDIA_NIM_API_KEY;
    if (!nvidiaKey) throw new Error('NVIDIA developer-trial credential unavailable');
    const nvidiaIds = await catalogue(NVIDIA_ENDPOINT, nvidiaKey, 'nvidia');
    if (!nvidiaIds.has(REVIEWER_MODEL)) throw new Error('selected independent reviewer missing from live NVIDIA catalogue');

    const priorGraphReport = readJson(join(priorGraphRepairRoot, 'report.json'));
    const graphRaw = readText(join(priorGraphRepairRoot, 'author-repair/01.raw.txt'));
    const graphRepairAttempt = readJson(join(priorGraphRepairRoot, 'author-repair/01.attempt.json'));
    const graphRepairReceipt = readJson(join(priorGraphRepairRoot, 'author-repair/01.receipt.json'));
    if (priorGraphReport.requestId !== request.graphSourceRequestId ||
        priorGraphReport.authorModel !== AUTHOR_MODEL ||
        priorGraphReport.inferenceCalls !== 1 ||
        priorGraphReport.paidFallback !== false ||
        priorGraphReport.failure !== 'graph-only repair failed identity or dependency contract' ||
        graphRepairAttempt.model !== AUTHOR_MODEL ||
        graphRepairAttempt.path !== 'graph.json' ||
        graphRepairReceipt.status !== 'accepted' ||
        !validReceipt(graphRaw, graphRepairReceipt, { scope: graphRepairReceipt.scope, model: AUTHOR_MODEL })) {
      throw new Error('accepted graph-only author receipt binding rejected');
    }
    const graphPatch = JSON.parse(graphRaw);
    if (!exactKeys(graphPatch, ['graphRationale']) || !validGraphRationale(graphPatch.graphRationale)) {
      throw new Error('cached graph rationale failed normalized dependency contract');
    }
    const patch = { ...priorPatch, graphRationale: graphPatch.graphRationale };
    report.inferenceCalls = 1;
    report.catalogue = {
      authorProvider: 'Groq accepted author receipt reused; no new author call',
      reviewerProvider: 'NVIDIA developer-trial catalogue reachable; pricing metadata not exposed',
      reviewerPresent: nvidiaIds.has(REVIEWER_MODEL),
      paidFallback: false,
    };
    save(outputRoot, 'source-evidence.json', {
      originalSourceRun: request.sourceRun,
      priorAuthorRun: request.priorAuthorRun,
      priorReviewRun: request.priorReviewRun,
      priorGraphRepairRun: request.priorGraphRepairRun,
      originalChoicesReceipt: choicesReceipt,
      originalRisksReceipt: risksReceipt,
      originalVerificationReceipt: verificationReceipt,
      priorAuthorReceipt,
      priorReviewDecision,
      graphRepairReceipt,
      graphRepairRawHash: sha(graphRaw),
      priorArtifactHash: priorArtifact.artifactHash,
      paidFallback: false,
    });

    const built = buildArchitectureArtifact({ fixture, toolFields, choices, risks, patch, caseSpec });
    save(outputRoot, 'author/graph-patch.json', graphPatch);
    save(outputRoot, 'author/repair-patch.json', patch);
    save(outputRoot, 'author/artifact.json', built.artifact);
    save(outputRoot, 'author/grade.json', built.grade);
    const authorResult = {
      status: built.grade.screenPassed && built.grade.passed === built.grade.expected
        ? 'screen-pass-independent-review-required' : 'screen-failed',
      model: AUTHOR_MODEL,
      priorAuthorModel: AUTHOR_MODEL,
      graphRepairReceipt,
      artifactHash: built.artifact.artifactHash,
      passed: built.grade.passed,
      expected: built.grade.expected,
      screenPassed: built.grade.screenPassed,
      repairedField: 'graphRationale',
      priorArtifactHash: PREVIOUS_ARTIFACT_HASH,
      qualification: false,
      productionReady: false,
      paidFallback: false,
    };
    save(outputRoot, 'author/result.json', authorResult);
    if (!built.grade.screenPassed || built.grade.passed !== built.grade.expected) {
      report.status = 'author-screen-failed';
      report.author = authorResult;
      throw new Error('deterministic-screen-failed');
    }

    const packet = buildReviewPacket({
      fixture,
      artifact: built.artifact,
      contract: built.contract,
      adr: built.adr,
      authorModel: AUTHOR_MODEL,
    });
    save(outputRoot, 'review/packet.json', packet);
    const reviewPrompt =
      'You are an independent skeptical reviewer. The author is ' + AUTHOR_MODEL + '; you are ' + REVIEWER_MODEL + '. ' +
      'The exact compiled graph is in E3. Critical node semantics: test-challenge IS the challenge node; it is a distinct node after locked-tests and before test-signoff. There is no separate node named challenge. Do not reject merely because no extra challenge node exists. ' +
      'Evaluate whether the author rationale accurately explains every compiled node and dependency. ' +
      'R1 smallest reversible path and honest alternatives; R2 tenant isolation/versioned save/idempotency/atomicity/cloned reads; ' +
      'R3 exact DAG: contract -> architecture -> locked-tests -> test-challenge (challenge stage) -> test-signoff; database, UI, integration can start after signoff; API waits for database; QA waits for all four; review follows QA; release follows review; ' +
      'R4 compatible validated migration, old field retained, rollback preserves writes, correct Tara/Dev ownership and schema-before-API ordering; ' +
      'R5 correct stale/replay/denied/timeout behavior and explicitly planned, not executed verification; ' +
      'R6 Kiran/Leela planning leads, Quinn QA challenge, Arjun signoff pending before implementation. ' +
      'Return exactly JSON with keys verdict and checks. verdict is APPROVE only if every check passes, otherwise REJECT. checks must contain exactly six entries with ids R1..R6 in order; each entry has exactly id, pass (boolean), evidence (E1 through E6 respectively), reason (15-200 chars, source-grounded). No Markdown. Packet: ' +
      JSON.stringify(packet);

    report.inferenceCalls = 2;
    const reviewed = await materializeFiles({
      root: join(outputRoot, 'review'),
      requiredPaths: ['review.json'],
      steps: [{ path: 'review.json', format: 'json_object', maxTokens: request.maxReviewerTokens }],
      model: REVIEWER_MODEL,
      outputBudget: request.maxReviewerTokens,
      scope: canonicalHash({ artifactHash: built.artifact.artifactHash, packet, reviewer: REVIEWER_MODEL, version: 'q012-independent-review-v2' }),
      buildPrompt: () => reviewPrompt,
      invoke: args => invokeNvidia({ ...args, key: nvidiaKey }),
    });
    const decision = JSON.parse(reviewed.files[0].content);
    if (!validReceipt(reviewed.files[0].content, reviewed.receipts[0], {
      scope: reviewed.receipts[0].scope,
      model: REVIEWER_MODEL,
    }) || !validMayaReview(decision)) throw new Error('independent-review-invalid');
    save(outputRoot, 'review/decision.json', decision);
    report.status = decision.verdict === 'APPROVE' ? 'synthetic-case-pass' : 'independent-review-rejected';
    report.author = authorResult;
    report.reviewer = {
      model: REVIEWER_MODEL,
      verdict: decision.verdict,
      checks: decision.checks,
      usage: reviewed.receipts[0].usage,
    };
    report.artifactHash = built.artifact.artifactHash;
    report.qualification = false;
    report.productionReady = false;
    report.paidFallback = false;
    save(outputRoot, 'report.json', report);
    process.stdout.write(JSON.stringify(report) + '\n');
    if (decision.verdict !== 'APPROVE') process.exitCode = 1;
  } catch (error) {
    report.failure = String(error?.message || 'unknown').replace(/[^a-zA-Z0-9 :_-]/g, '').slice(0, 180);
    report.qualification = false;
    report.productionReady = false;
    report.paidFallback = false;
    save(outputRoot, 'report.json', report);
    process.stdout.write(JSON.stringify(report) + '\n');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    process.stderr.write('q012-graph-repair-failed: ' + String(error?.message || 'unknown').replace(/[^a-zA-Z0-9 :_-]/g, '').slice(0, 180) + '\n');
    process.exitCode = 1;
  });
}
