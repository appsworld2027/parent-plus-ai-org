import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const OPENROUTER = 'https://openrouter.ai/api/v1';
const NVIDIA = 'https://integrate.api.nvidia.com/v1';
const GROQ = 'https://api.groq.com/openai/v1';

export const previouslyTriedOpenRouter = Object.freeze([
  'google/gemma-4-31b-it:free',
  'baidu/ernie-5.5-flash-preview:free',
  'google/gemma-4-26b-a4b-it:free',
]);

export const knownNvidiaRoutes = Object.freeze({
  'deepseek-ai/deepseek-v3.2': 'not present in prior catalog',
  'deepseek-ai/deepseek-v3.1': 'not present in prior catalog',
  'deepseek-ai/deepseek-r1-0528': 'not present in prior catalog',
  'moonshotai/kimi-k3.1-pro': 'catalogued; prior request timed out',
  'z-ai/glm-5.3-flash': 'catalogued; prior request timed out',
  'stepfun-ai/step-5-preview': 'catalogued; prior request timed out',
  'minimaxai/minimax-m3.1-flash': 'catalogued; prior request timed out',
  'nvidia/nemotron-3-ultra-550b-a55b': 'catalogued; prior output truncated',
  'google/gemma-3-12b-it': 'catalogued; prior inference returned HTTP 404',
});

export const knownGroqRoutes = Object.freeze({
  'openai/gpt-oss-120b': 'prior HTTP 429; do not retry without quota evidence',
  'qwen/qwen3.8-27b': 'prior independent review success; later quota unavailable',
  'qwen/qwen3-32b': 'catalogue only; not yet qualified',
  'llama-3.3-70b-versatile': 'catalogue only; not yet qualified',
});

export function isZeroPriceFreeModel(row) {
  const pricing = row?.pricing;
  if (typeof row?.id !== 'string' || !row.id.endsWith(':free')) return false;
  if (!pricing || typeof pricing !== 'object' ||
      !Object.hasOwn(pricing, 'prompt') || !Object.hasOwn(pricing, 'completion')) return false;
  const values = Object.values(pricing);
  return values.length > 0 && values.every(v => v !== null && v !== '' && Number.isFinite(Number(v)) && Number(v) === 0);
}

export function summarizeOpenRouter(keyInfo, rows) {
  const list = Array.isArray(rows) ? rows : [];
  const freeTierConfirmed = keyInfo?.is_free_tier === true;
  const freeRows = list.filter(isZeroPriceFreeModel);
  const eligible = freeTierConfirmed ? freeRows : [];
  const strict = eligible.filter(x => Array.isArray(x.supported_parameters) && x.supported_parameters.includes('response_format'));
  const previous = new Set(previouslyTriedOpenRouter);
  const brief = x => ({
    id: x.id,
    name: typeof x.name === 'string' ? x.name : null,
    contextLength: Number.isSafeInteger(x.context_length) ? x.context_length : null,
    supportsResponseFormat: Array.isArray(x.supported_parameters) && x.supported_parameters.includes('response_format'),
    previouslyAttempted: previous.has(x.id),
  });
  const numeric = x => typeof x === 'number' && Number.isFinite(x) ? x : null;
  const rate = keyInfo?.rate_limit && typeof keyInfo.rate_limit === 'object' ? {
    requests: numeric(keyInfo.rate_limit.requests),
    interval: typeof keyInfo.rate_limit.interval === 'string' ? keyInfo.rate_limit.interval : null,
  } : null;
  return {
    status: freeTierConfirmed ? 'free-tier-confirmed' : 'free-tier-not-confirmed',
    freeTierConfirmed,
    usage: numeric(keyInfo?.usage),
    limit: numeric(keyInfo?.limit),
    rateLimit: rate,
    catalogCount: list.length,
    zeroPriceFreeCount: freeRows.length,
    strictJsonCandidates: strict.map(brief).slice(0, 40),
    otherZeroPriceFreeModels: eligible.filter(x => !strict.includes(x)).map(brief).slice(0, 40),
    previouslyAttempted: freeRows.filter(x => previous.has(x.id)).map(brief),
  };
}

export function summarizeNvidia(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const ids = new Set(list.map(x => x?.id).filter(x => typeof x === 'string'));
  return {
    status: 'catalogue-only; developer-trial pricing is not exposed by this endpoint',
    catalogCount: list.length,
    knownRoutes: Object.entries(knownNvidiaRoutes).map(([id, priorOutcome]) => ({
      id, present: ids.has(id), priorOutcome,
    })),
    otherModelIds: [...ids].filter(id => !Object.hasOwn(knownNvidiaRoutes, id)).slice(0, 40),
    inferenceExecuted: false,
  };
}

export function summarizeGroq(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const ids = new Set(list.map(x => x?.id).filter(x => typeof x === 'string'));
  return {
    status: 'catalogue-only; live free-tier quota is not exposed by this endpoint',
    catalogCount: list.length,
    knownRoutes: Object.entries(knownGroqRoutes).map(([id, priorOutcome]) => ({
      id, present: ids.has(id), priorOutcome,
    })),
    otherModelIds: [...ids].filter(id => !Object.hasOwn(knownGroqRoutes, id)).slice(0, 40),
    lastObservedQuotaBlock: 'HTTP 429 on 2026-11-28; no inference retry in this preflight',
    inferenceExecuted: false,
  };
}

async function getJson(fetchImpl, url, key) {
  if (!key) return { status: 'credential-not-configured', body: null };
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + key },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return { status: 'http-' + response.status, body: null };
    return { status: 'ok', body: await response.json() };
  } catch (error) {
    return { status: error?.name === 'TimeoutError' ? 'timeout' : 'transport-error', body: null };
  }
}

export async function runPreflight({
  env = process.env,
  fetchImpl = fetch,
  request = { requestId: 'local-test', scope: 'metadata-only', noInference: true, paidFallback: false },
} = {}) {
  if (!request || request.scope !== 'metadata-only' || request.noInference !== true || request.paidFallback !== false) {
    throw new Error('metadata-only request contract rejected');
  }
  const [orKey, orModels, nvModels, grModels] = await Promise.all([
    getJson(fetchImpl, OPENROUTER + '/key', env.OPENROUTER_API_KEY),
    getJson(fetchImpl, OPENROUTER + '/models', env.OPENROUTER_API_KEY),
    getJson(fetchImpl, NVIDIA + '/models', env.NVIDIA_NIM_API_KEY),
    getJson(fetchImpl, GROQ + '/models', env.GROQ_API_KEY),
  ]);
  const keyInfo = orKey.body?.data ?? orKey.body;
  return {
    requestId: request.requestId,
    scope: 'metadata-only',
    generatedAt: new Date().toISOString(),
    providers: {
      openrouter: {
        keyStatus: orKey.status,
        catalogStatus: orModels.status,
        summary: summarizeOpenRouter(keyInfo, orModels.body?.data),
      },
      nvidia: {
        catalogStatus: nvModels.status,
        summary: summarizeNvidia(nvModels.body?.data),
      },
      groq: {
        catalogStatus: grModels.status,
        summary: summarizeGroq(grModels.body?.data),
      },
    },
    inferenceRequests: 0,
    productDataUsed: false,
    paidFallback: false,
    secretsPrinted: false,
  };
}

async function main() {
  const requestPath = process.argv[2] || 'trial/concept-role-loop/free-model-catalog-request.json';
  const outputPath = process.argv[3] || 'trial-output/free-model-catalog.json';
  const request = JSON.parse(readFileSync(requestPath, 'utf8'));
  const result = await runPreflight({ request });
  mkdirSync(dirname(outputPath), { recursive: true, mode: 0o700 });
  writeFileSync(outputPath, JSON.stringify(result, null, 2) + '\n', { mode: 0o600 });
  process.stdout.write(JSON.stringify(result) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    process.stderr.write('metadata-preflight-failed: ' + String(error?.message || 'unknown').replace(/[^a-zA-Z0-9 :_-]/g, '').slice(0, 160) + '\n');
    process.exitCode = 1;
  });
}
