// Current catalog recheck for explicitly selected qualification routes. This
// does not admit a model, make an inference request, or confer runtime rights.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { validateProviderAdapterRoute } from "./provider-adapter.mjs";
import { verifyQualificationRouteScope } from "./course-pilot/eligibility.mjs";

const zero = value => value === 0 || (typeof value === "string" && /^0(?:\.0+)?$/.test(value));

export async function verifyCurrentQualificationRoute(routeId, eligibility, fetchImpl = globalThis.fetch) {
  const matches = (eligibility?.eligibleRoutes || []).filter(item=>item.id === routeId);
  if (matches.length !== 1 || !eligibility?.eligibleModels?.includes(routeId)) {
    throw new Error("Requested qualification route is absent from current eligible routes");
  }
  const route = verifyQualificationRouteScope(validateProviderAdapterRoute(matches[0]));
  if (route.qualificationOnly === true && eligibility.qualificationRoute !== routeId) {
    throw new Error("Scoped receipt does not bind the exact qualification route");
  }
  if (route.provider !== "kilo") {
    return { routeId, currentCatalogZero: null, evidence:"current-owner-receipt-only" };
  }
  // Fixed, public, anonymous catalog GET only. No auth/BYOK or redirects.
  const response = await fetchImpl("https://ai-gateway.kilo.ai/api/v1/models", {
    method:"GET", headers:{Accept:"application/json"}, redirect:"error",
    signal:AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Kilo current catalog is unavailable");
  const body = await response.json();
  const found = Array.isArray(body?.data) ? body.data.filter(model=>model?.id === route.modelId) : [];
  if (found.length !== 1 || !zero(found[0]?.pricing?.prompt) || !zero(found[0]?.pricing?.completion)) {
    throw new Error("Kilo current catalog does not uniquely verify the exact model at zero input/output price");
  }
  const params = found[0]?.supported_parameters;
  if (Array.isArray(params) && (!params.includes("tools") || !params.includes("tool_choice"))) {
    throw new Error("Kilo current catalog does not advertise required tool calling support for the exact model");
  }
  return { routeId, currentCatalogZero:true, toolsListed:Array.isArray(params) ? true : null, evidence:"anonymous-exact-free-model-catalog" };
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
