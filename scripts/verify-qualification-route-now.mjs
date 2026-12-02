// Current catalog recheck for explicitly selected qualification routes. This
// does not admit a model, make an inference request, or confer runtime rights.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { validateProviderAdapterRoute } from "./provider-adapter.mjs";
import { verifyQualificationRouteScope } from "./course-pilot/eligibility.mjs";

import { inspectExactFreeCatalogModel } from "./free-model-catalog.mjs";

export async function verifyCurrentQualificationRoute(routeId, eligibility, fetchImpl = globalThis.fetch) {
  const matches = (eligibility?.eligibleRoutes || []).filter(item=>item.id === routeId);
  if (matches.length !== 1 || !eligibility?.eligibleModels?.includes(routeId)) {
    throw new Error("Requested qualification route is absent from current eligible routes");
  }
  const route = verifyQualificationRouteScope(validateProviderAdapterRoute(matches[0]));
  if (route.qualificationOnly === true && eligibility.qualificationRoute !== routeId) {
    throw new Error("Scoped receipt does not bind the exact qualification route");
  }
  const catalogBase = route.provider === "kilo" ? "https://ai-gateway.kilo.ai/api/v1" :
    route.provider === "openrouter" ? "https://openrouter.ai/api/v1" : null;
  if (!catalogBase) return { routeId, currentCatalogZero: null, evidence:"current-owner-receipt-only" };
  if (route.baseUrl !== catalogBase || route.apiFormat !== "openai_chat" || !route.modelId.endsWith(":free")) {
    throw new Error("Exact " + route.provider + " qualification requires its fixed free-model catalog endpoint");
  }
  // Fixed, public, anonymous catalog GET only. No auth/BYOK or redirects.
  const response = await fetchImpl(catalogBase + "/models", {
    method:"GET", headers:{Accept:"application/json"}, redirect:"error",
    signal:AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(route.provider + " current catalog is unavailable");
  const body = await response.json();
  const found = inspectExactFreeCatalogModel(body,route.modelId);
  if (!found) {
    throw new Error(route.provider + " current catalog does not uniquely verify the exact zero-price model and required tool calling support");
  }
  return { routeId, currentCatalogZero:true, toolsListed:found.toolsListed, evidence:"anonymous-exact-free-model-catalog" };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [routeId, file] = process.argv.slice(2);
    if (!routeId || !file) throw new Error("Usage: verify-qualification-route-now.mjs <route-id> <eligibility-file>");
    const result = await verifyCurrentQualificationRoute(routeId, JSON.parse(readFileSync(file,"utf8")));
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error("::error::" + error.message);
    process.exitCode = 1;
  }
}
