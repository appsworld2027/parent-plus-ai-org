// Public, read-only model catalog discovery. Candidate rows are not eligibility
// receipts, do not admit a role, and cannot authorize inference.
import { pathToFileURL } from "node:url";

const CATALOGS = Object.freeze({
  kilo: "https://ai-gateway.kilo.ai/api/v1/models",
  openrouter: "https://openrouter.ai/api/v1/models",
});
const EXACT_FREE_ID = /^[A-Za-z0-9][A-Za-z0-9._+-]*(?:\/[A-Za-z0-9][A-Za-z0-9._+-]*)+:free$/;
const REQUIRED_PRICES = ["prompt", "completion"];
const OPTIONAL_TEXT_PRICES = ["request", "internal_reasoning", "input_cache_read", "input_cache_write"];

export const explicitZeroPrice = value =>
  value === 0 || (typeof value === "string" && /^0(?:\.0+)?$/.test(value));

function catalogRows(catalog) {
  if (!catalog || !Array.isArray(catalog.data)) throw new Error("Provider model catalog is malformed");
  return catalog.data;
}

// Reject duplicated model identities, implicit/coerced zeroes and priced
// per-request, reasoning or cache fields (when advertised). An absent tool
// declaration is unknown, not proof; a contradictory declaration is rejected.
export function inspectExactFreeCatalogModel(catalog, modelId) {
  const rows = catalogRows(catalog);
  if (typeof modelId !== "string" || modelId.length > 256 || !EXACT_FREE_ID.test(modelId)) return null;
  const matches = rows.filter(entry => entry?.id === modelId);
  if (matches.length !== 1) return null;
  const item = matches[0];
  const prices = item.pricing;
  if (!prices || typeof prices !== "object" || Array.isArray(prices) ||
      !REQUIRED_PRICES.every(key => explicitZeroPrice(prices[key])) ||
      OPTIONAL_TEXT_PRICES.some(key => Object.hasOwn(prices,key) && !explicitZeroPrice(prices[key]))) return null;
  const parameters = item.supported_parameters;
  if (parameters !== undefined && (!Array.isArray(parameters) ||
      !parameters.includes("tools") || !parameters.includes("tool_choice"))) return null;
  return { id: modelId, pricing: { prompt: String(prices.prompt), completion: String(prices.completion) },
    toolsListed: parameters === undefined ? null : true };
}

export function discoverCatalogCandidates(provider, catalog) {
  if (!Object.hasOwn(CATALOGS,provider)) throw new Error("Provider has no configured read-only public catalog");
  const rows = catalogRows(catalog);
  const candidates = [...new Set(rows.map(row => row?.id))].flatMap(id => {
    const candidate = inspectExactFreeCatalogModel(catalog,id);
    return candidate ? [candidate] : [];
  });
  candidates.sort((a,b)=>a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return { schema:"ai-org-free-catalog-discovery/v1", provider, candidates,
    inferenceAuthorized:false, adapterQualified:false, roleAdmission:false,
    billingStatus:"catalog-price-only; independent entitlement and terms still required" };
}

export async function fetchFreeCatalogCandidates(provider, fetchImpl = globalThis.fetch) {
  if (!Object.hasOwn(CATALOGS,provider)) throw new Error("Provider has no configured read-only public catalog");
  // No credentials, arbitrary destinations, inference request or redirect.
  const response = await fetchImpl(CATALOGS[provider], {method:"GET", headers:{Accept:"application/json"},
    redirect:"error",signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error("Provider catalog is unavailable");
  return discoverCatalogCandidates(provider,await response.json());
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(await fetchFreeCatalogCandidates(process.argv[2]),null,2)); }
  catch (error) { console.error("Catalog discovery failed: " + error.message); process.exitCode=1; }
}
