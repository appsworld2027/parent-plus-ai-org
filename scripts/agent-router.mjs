#!/usr/bin/env node
// Decides which agent (and engine) should act on an issue/PR, based on its ai:* stage label.
// Pure logic + a small CLI used by .github/workflows/agent-worker.yml.
// CLI: node agent-router.mjs --labels "ai:build" [--pr] [--body-file f] [--number N] [--repo o/r]
//      ENGINE_FREE is true only after the current generic provider-eligibility receipt is validated.
import { DEFAULT_PRODUCT_DOCS_FOLDER, normalizeProductDocsFolder, readProductDocsFolder } from "./product-docs.mjs";
import { readFileSync, appendFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { realpathSync } from "node:fs";
import { selectExecutionStrategy, strategyPrompt } from "./execution-strategy.mjs";
import { selectIntelligentModel } from "./model-selector.mjs";
import { selectCapabilityPacks, renderCapabilityPackPrompt } from "./capability-packs.mjs";

export { selectIntelligentModel };

const AUTONOMY_POLICY = JSON.parse(readFileSync(fileURLToPath(new URL("../governance/AUTONOMY_POLICY.json", import.meta.url)), "utf8"));

// True when this file is the program being run (also through symlinked paths such as a mounted handbook).
function isMain(url) { try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(url)); } catch { return false; } }

const AGENTS_DIR = fileURLToPath(new URL("../org/agents/", import.meta.url));

// The adopted controller/qualification hold cannot be released by a provider receipt or file presence.
export const STANDARD_EXECUTION_HOLD_REASON = "Standard execution held: trusted role admission and independently verified controller/write-credential isolation are not established. No inference attempted.";

export const STAGE_ROLE = {
  "ai:discovery": "maya-ai-pm",
  "ai:plan": "arjun-cpto",
  "ai:lane-a": "kiran-pjm-a",
  "ai:lane-b": "leela-pjm-b",
  "ai:design": "iris-design",
  "ai:database": "tara-database",
  "ai:integration": "ravi-integration",
  "ai:tests": "quinn-qa",
  "ai:tests-review": "quinn-qa",
  "ai:tests-signoff": "arjun-cpto",
  "ai:build": "dev-coder",
  "ai:qa": "quinn-qa",
  "ai:review": "rex-reviewer",
  "ai:fix": "dev-coder",
  "ai:release-ops": "sam-release",
};
// Seat per stage (AI Org v3 RACI): the same role can sit in different seats on different models.
export const STAGE_SEAT = { "ai:tests": "author", "ai:tests-review": "challenger", "ai:tests-signoff": "accountable" };
// No agent: founder gates, blocked items, and loop-controller stages (scripts/loop.mjs drives them).
const NO_AGENT = ["ai:founder-decision", "ai:founder-test", "ai:blocked", "ai:release", "ai:delivery", "ai:contract"];
const STAGE_ORDER = [...NO_AGENT, ...Object.keys(STAGE_ROLE)];

// Engine preference when no engine:* label is set, among the allowed engines.
export const ENGINES = ["free"];
// Canonical engine policy comes from governance/AUTONOMY_POLICY.json.
// No paid fallback is permitted. Background execution remains separately gated below.
export const ALLOWED_ENGINES = Object.freeze([...AUTONOMY_POLICY.execution.allowedEngines]);

// Free engine = Claude Code CLI through the pinned Free Claude Code adapter, backed by any qualified zero-charge provider.
// Provider/model preferences are advisory; model quality is tracked by independent regression evidence.
export function resolveFreeRoutePolicy(policy) {
  const e=policy?.execution,p=e?.providerPolicy,freedom=e?.modelFreedom;
  if(!e||!p||p.mode!=="free-only"||p.paidFallback!==false||p.subscriptionAuthentication!==false||
     p.reviewerModelFamilyMustDifferFromBuilder!==true||!Array.isArray(e.allowedEngines)||
     e.allowedEngines.length!==1||e.allowedEngines[0]!=="free"||
     freedom?.providerSelection!=="provider-agnostic"||freedom?.paidInferenceAllowed!==false||
     freedom?.paidFallbackAllowed!==false)throw new Error("Unsupported model policy: provider-agnostic free-only routing and no paid fallback are required.");
  if(p.eligibilityRequired!==true||p.eligibilityVariable!=="AI_ORG_PROVIDER_ELIGIBILITY"||
     p.billingGuard!=="provider-enforced-no-charge"||p.unverifiedAction!=="pause"||p.receiptMaxAgeDays!==30)
    throw new Error("Free inference requires a current provider-enforced zero-charge eligibility receipt.");
  const ordinary=p.builderPreference,evaluation=p.evaluationBuilderPreference,reviewer=p.independentReviewer;
  const validRoute=id=>typeof id==="string"&&/^[a-z0-9][a-z0-9._-]{0,63}\/[A-Za-z0-9][A-Za-z0-9._:/+-]{0,255}$/.test(id);
  const unique=values=>Array.isArray(values)&&values.length>0&&new Set(values).size===values.length;
  if(!unique(ordinary)||!ordinary.every(validRoute)||!unique(evaluation)||!evaluation.every(validRoute)||
     !validRoute(reviewer)||ordinary.includes(reviewer)||evaluation.includes(reviewer)||
     !ordinary.every(model=>evaluation.includes(model))||e.freeModels?.builder!==ordinary[0]||
     e.freeModels?.builderPreferred!==ordinary[0]||e.freeModels?.reviewer!==reviewer)
    throw new Error("Inconsistent advisory model preferences; reconcile the authoritative policy before executing.");
  return Object.freeze({builderPreference:Object.freeze([...ordinary]),evaluationBuilderPreference:Object.freeze([...evaluation]),
    independentReviewer:reviewer,nvidiaEvaluationBuilder:e.freeModels?.nvidiaEvaluationBuilder||""});
}

export function resolveMultiProviderFallbackCatalog(policy = AUTONOMY_POLICY) {
  const e=policy?.execution,p=e?.providerPolicy,cat=p?.freeFallbackCatalog;
  if(!e||!p||!cat||cat.enabled!==true||cat.paidFallback!==false||cat.requireProviderEligibility!==true||
     cat.requireDistinctReviewerFamily!==true||p.paidFallback!==false||e.allowPaidFallback!==false)
    throw new Error("free-only multi-provider fallback preferences must remain enabled, zero-charge and family-independent.");
  const validRoute=id=>typeof id==="string"&&/^[a-z0-9][a-z0-9._-]{0,63}\/[A-Za-z0-9][A-Za-z0-9._:/+-]{0,255}$/.test(id);
  const providers=Array.isArray(cat.providers)?cat.providers.filter(x=>typeof x==="string"):[];
  const families=cat.modelFamilies&&typeof cat.modelFamilies==="object"?cat.modelFamilies:{};
  const builders=cat.builderFallbackChain,reviewers=cat.reviewerFallbackChain;
  if(!Array.isArray(builders)||!builders.length||!Array.isArray(reviewers)||!reviewers.length||
     !builders.every(validRoute)||!reviewers.every(validRoute)||
     [...builders,...reviewers].some(id=>typeof families[id]!=="string"||!families[id].trim()))
    throw new Error("Invalid advisory model preferences in freeFallbackCatalog.");
  return Object.freeze({providers:Object.freeze([...providers]),builderFallbackChain:Object.freeze([...builders]),
    reviewerFallbackChain:Object.freeze([...reviewers]),modelFamilies:Object.freeze({...families})});
}

export function chooseMultiProviderFreeRoute({
  catalog=resolveMultiProviderFallbackCatalog(AUTONOMY_POLICY),reviewerSeat=false,builderModel="",
  eligibleProviders={},eligibleModels=null,eligibleRoutes=[],requestedModel=""
}={}) {
  const preferences=reviewerSeat?catalog.reviewerFallbackChain:catalog.builderFallbackChain;
  const families={...catalog.modelFamilies};
  for(const route of eligibleRoutes||[])if(route?.id&&route.modelFamily)families[route.id]=route.modelFamily;
  const routeOrder=(eligibleRoutes||[]).slice().sort((a,b)=>(a.preferenceRank??1000)-(b.preferenceRank??1000)).map(x=>x.id);
  const eligible=new Set(Array.isArray(eligibleModels)?eligibleModels:routeOrder);
  const builderBase=typeof builderModel==="string"?builderModel.split("@")[0]:"";
  const builderFamily=families[builderBase]||"";
  const candidates=[...new Set([...routeOrder,...preferences])].filter(id=>{
    const provider=id.split("/")[0];
    return eligible.has(id)&&eligibleProviders?.[provider]===true&&
      (!reviewerSeat||(builderFamily&&id!==builderBase&&families[id]&&families[id]!==builderFamily));
  });
  const requested=typeof requestedModel==="string"?requestedModel:"";
  const [reqBase,reqEffort,extra]=requested.split("@");
  const validEffort=reqEffort===undefined||(extra===undefined&&["off","low","medium","high","xhigh","max"].includes(reqEffort));
  const override=validEffort&&candidates.includes(reqBase)?requested:"";
  const selected=override||candidates[0]||"",selectedBase=selected.split("@")[0];
  return {selected,provider:selectedBase?selectedBase.split("/")[0]:"",family:selectedBase?(families[selectedBase]||""):"",
    fallbackChain:candidates,fallbackUsed:Boolean(selected&&selectedBase!==preferences[0]),overrideRejected:Boolean(requested&&!override),skippedReasons:[]};
}

const FREE_ROUTING = resolveFreeRoutePolicy(AUTONOMY_POLICY);
export const FREE_MODELS = Object.freeze({
  builder: FREE_ROUTING.builderPreference[0],
  nvidiaBuilder: FREE_ROUTING.nvidiaEvaluationBuilder,
  reviewer: FREE_ROUTING.independentReviewer
});

// Configuration is not proof of provider entitlement. The caller still supplies
// observed provider availability; synthetic evaluation is a separate gate.
export function choosePolicyModel({ policy = FREE_ROUTING, reviewerSeat = false, evaluation = false, freeProviders = {}, requestedModel = "" }) {
  const candidates = reviewerSeat ? [policy.independentReviewer] :
    evaluation ? policy.evaluationBuilderPreference : policy.builderPreference;
  const available = model => freeProviders[model.split("/")[0]] === true;
  const requested = typeof requestedModel === "string" ? requestedModel : "";
  const [base, effort, extra] = requested.split("@");
  const validEffort = effort === undefined || (["off", "low", "medium", "high", "xhigh", "max"].includes(effort) && extra === undefined);
  const override = validEffort && candidates.includes(base) && available(base) ? requested : "";
  return { selected: override || candidates.find(available) || "", overrideRejected: !!requested && !override };
}
const REVIEW_ROLES = ["quinn-qa", "rex-reviewer"];

export const STAGE_TASK_CLASS = Object.freeze({
  "ai:discovery":"product-reasoning","ai:plan":"architecture","ai:lane-a":"delivery-planning","ai:lane-b":"delivery-planning",
  "ai:design":"ux-design","ai:database":"database-engineering","ai:integration":"integration-engineering",
  "ai:tests":"test-authoring","ai:tests-review":"independent-review","ai:tests-signoff":"architecture-review",
  "ai:build":"software-engineering","ai:qa":"quality-assurance","ai:review":"code-review","ai:fix":"debugging","ai:release-ops":"release-engineering"
});
export function workerModelCandidates({stage,role,reviewerSeat,requestedModel,settings,eligibleModels,eligibleRoutes=[],builderModel=""}) {
  const catalogue=resolveMultiProviderFallbackCatalog();
  if(typeof settings==="boolean")settings={enabled:settings};
  const allowedSettings=new Set(["enabled","models","builderModel","taskClasses"]);
  if(settings&&(typeof settings!=="object"||Array.isArray(settings)||Object.keys(settings).some(key=>!allowedSettings.has(key))))throw Error("Invalid AI_ORG_FREE_MODEL_ROUTING settings");
  const {enabled=true,models={},builderModel:configuredBuilderModel="",taskClasses={}}=settings||{};
  if(typeof enabled!=="boolean"||!models||typeof models!=="object"||Array.isArray(models)||!taskClasses||typeof taskClasses!=="object"||Array.isArray(taskClasses)||(configuredBuilderModel!==""&&typeof configuredBuilderModel!=="string"))throw Error("Invalid AI_ORG_FREE_MODEL_ROUTING settings");
  const validKeys=new Set([...Object.keys(STAGE_ROLE),...Object.values(STAGE_ROLE)]),taskKeys=new Set(Object.values(STAGE_TASK_CLASS));
  const validRoute=id=>typeof id==="string"&&/^[a-z0-9][a-z0-9._-]{0,63}\/[A-Za-z0-9][A-Za-z0-9._:/+-]{0,255}$/.test(id);
  const asList=value=>value===undefined||value===null?[]:Array.isArray(value)?value:[value];
  const validPreference=value=>{if(typeof value!=="string")return false;const [base,effort,extra]=value.split("@");return validRoute(base)&&(effort===undefined||(extra===undefined&&["off","low","medium","high","xhigh","max"].includes(effort)));};
  if(Object.entries(models).some(([key,value])=>!validKeys.has(key)||!asList(value).length||!asList(value).every(validPreference))||Object.entries(taskClasses).some(([key,value])=>!taskKeys.has(key)||!asList(value).length||!asList(value).every(validPreference)))throw Error("Invalid advisory role, stage or task-class model preference in AI_ORG_FREE_MODEL_ROUTING");
  if(configuredBuilderModel&&!validPreference(configuredBuilderModel))throw Error("builderModel must identify the exact previously selected builder route");
  const qualificationOnly=new Set((eligibleRoutes||[]).filter(x=>x.qualificationOnly===true).map(x=>x.id));
  const eligible=new Set((Array.isArray(eligibleModels)?eligibleModels:(eligibleRoutes||[]).map(x=>x.id)).filter(id=>!qualificationOnly.has(id)));
  const families={...catalogue.modelFamilies};for(const item of eligibleRoutes||[])if(item?.id&&item.modelFamily)families[item.id]=item.modelFamily;
  const chain=reviewerSeat?catalogue.reviewerFallbackChain:catalogue.builderFallbackChain;
  const orderedRoutes=(eligibleRoutes||[]).slice().sort((a,b)=>(a.preferenceRank??1000)-(b.preferenceRank??1000)).map(x=>x.id);
  const configured=asList(models[stage]??models[role]),taskClass=STAGE_TASK_CLASS[stage]||"general",taskPreferences=asList(taskClasses[taskClass]);
  const requested=typeof requestedModel==="string"&&requestedModel?[requestedModel]:[];
  const builderDefault=!reviewerSeat&&configuredBuilderModel?[configuredBuilderModel]:[];
  const preferenceEntries=[
    ...configured.map(value=>({value,source:"user-role-stage-preference"})),
    ...requested.map(value=>({value,source:"product-manifest-preference"})),
    ...taskPreferences.map(value=>({value,source:"user-task-class-preference"})),
    ...builderDefault.map(value=>({value,source:"user-builder-preference"})),
    ...orderedRoutes.map(value=>({value,source:"eligible-route-preference-rank"})),
    ...chain.map(value=>({value,source:"legacy-bootstrap-preference"}))
  ];
  const parsed=preferenceEntries.filter(entry=>validPreference(entry.value)).map(entry=>{
    const [base,effort]=entry.value.split("@");
    return {base,effort:effort||"",source:entry.source};
  });
  const unique=new Map();for(const item of parsed)if(!unique.has(item.base))unique.set(item.base,item);
  const builderPreference=builderModel||configuredBuilderModel,builderBase=builderPreference?builderPreference.split("@")[0]:"",builderFamily=families[builderBase]||"";
  if(reviewerSeat&&(!builderBase||!eligible.has(builderBase)||!builderFamily))return {candidates:[],overrideRejected:Boolean(requested.length),taskClass,selectionSource:"blocked",reason:"Independent review requires the exact actual builder route in AI_ORG_FREE_MODEL_ROUTING.builderModel or the authenticated builder receipt; a default preference is not sufficient."};
  const candidates=[...unique.values()].filter(item=>eligible.has(item.base)).filter(item=>!reviewerSeat||(item.base!==builderBase&&families[item.base]&&families[item.base]!==builderFamily));
  const primary=configured[0]||requested[0]||taskPreferences[0]||builderDefault[0]||orderedRoutes[0]||chain[0]||"",primaryBase=primary.split("@")[0];
  const result=enabled?candidates:candidates.filter(item=>item.base===primaryBase).slice(0,1);
  const requestedBase=requested[0]?.split("@")[0]||"",resultBases=new Set(result.map(item=>item.base)),overrideRejected=Boolean(requestedBase&&!resultBases.has(requestedBase));
  const selectionSource=result[0]?.source||"no-eligible-route";
  return {candidates:result.map(item=>item.effort?item.base+"@"+item.effort:item.base),overrideRejected,taskClass,selectionSource,reason:result.length?"":"No eligible route satisfies the requested preference and reviewer-family constraints."};
}

export function agentInfo(slug, dir = AGENTS_DIR) {
  const raw = readFileSync(`${dir}${slug}.md`, "utf8");
  const meta = Object.fromEntries(raw.split("\n---")[0].split("\n").filter((l) => l.includes(":")).map((l) => {
    const i = l.indexOf(":"); return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
  }));
  return { slug, name: meta.name, role: meta.role, model: meta.model };
}

export function exactQualificationCandidate({requested, reviewerSeat, builderModel, eligibleModels, eligibleRoutes, freeProviders}) {
  if (typeof requested !== "string" || !/^[a-z0-9][a-z0-9._-]{0,63}\/[A-Za-z0-9][A-Za-z0-9._:/+-]{0,255}$/.test(requested)) return "";
  const catalog = resolveMultiProviderFallbackCatalog();
  const match = eligibleRoutes.find(route => route.id === requested);
  if (!match || !eligibleModels.includes(requested) || freeProviders[match.provider] !== true ||
      match.id !== match.provider + "/" + match.modelId || match.observedIdentity !== match.modelId ||
      match.zeroChargeVerified === false || match.paidFallback === true || match.termsVerified === false ||
      match.privateOrCustomerData === true || (match.dataClass !== undefined && match.dataClass !== "public-source-and-synthetic-only") ||
      (catalog.modelFamilies[match.id] && catalog.modelFamilies[match.id] !== match.modelFamily)) return "";
  if (reviewerSeat) {
    const builder = (builderModel || "").split("@")[0];
    const builderRoute = eligibleRoutes.find(route => route.id === builder);
    const family = catalog.modelFamilies[builder] || builderRoute?.modelFamily;
    if (!family || !match.modelFamily || match.id === builder || match.modelFamily === family ||
        (builderRoute?.modelFamily && family !== builderRoute.modelFamily)) return "";
  }
  return match.id;
}

export function route({ labels = [], body = "", isPR = false, engines = { free: false }, freeModel = "", allowed = ALLOWED_ENGINES, supervisedTrial = false, syntheticSmoke = false, syntheticQualification = false, freeProviders = {}, multiProviderFallback = false, legacyPolicyRouting = false, builderModel = "", eligibleModels = null, workerRouting = null, qualificationRoute = "", dataClass = "public-source-and-synthetic-only", runtimeMode = null } = {}) {
  const policyAllowed = new Set(ALLOWED_ENGINES);
  engines = Object.fromEntries(ENGINES.map((e) => [e, policyAllowed.has(e) && allowed.includes(e) && !!engines[e]]));
  freeProviders = Object.fromEntries(Object.entries(freeProviders || {}).filter(([provider,available]) => /^[a-z0-9][a-z0-9._-]{0,63}$/.test(provider) && available === true));
  const stage = STAGE_ORDER.find((s) => labels.includes(s));
  if (!stage) return { action: "skip", reason: "no ai:* stage label" };
  if (NO_AGENT.includes(stage)) return { action: "skip", stage, reason: `${stage} waits for a founder or a project manager` };

  let role = STAGE_ROLE[stage];
  if (stage === "ai:build" || stage === "ai:fix") {
    const owner = (body.match(/^\s*Owner:\s*(\w+)/im) || [])[1]?.toLowerCase();
    if (owner === "tara") role = "tara-database";
    if (owner === "ravi") role = "ravi-integration";
  }

  // Pure routing previews omit runtimeMode; the actual worker CLI always supplies it.
  // Until the canonical trusted controller implements admission, only readonly may route.
  if (runtimeMode !== null && runtimeMode !== "readonly") {
    return { action: "pause", stage, role, seat: STAGE_SEAT[stage] || "", reason: STANDARD_EXECUTION_HOLD_REASON };
  }

  const wanted = ENGINES.find((e) => labels.includes(`engine:${e}`)) || null;
  let preferred = wanted || ENGINES.find((e) => engines[e]) || "free";
  // Independence: QA and review prefer an engine that did NOT author the PR.
  if ((stage === "ai:qa" || stage === "ai:review") && isPR && wanted) {
    preferred = ENGINES.filter((e) => e !== wanted).find((e) => engines[e]) || wanted;
  }
  const engine = engines[preferred] ? preferred : ENGINES.find((e) => engines[e]) || null;

  if (!engine) return { action: "pause", stage, role, reason: "no allowed engine is connected (free models only)" };
  // Enforce the machine-readable autonomy gate. If background execution is disabled, only an explicit supervised trial may run.
  if (AUTONOMY_POLICY.execution.backgroundEnabled !== true && !supervisedTrial) return { action: "pause", stage, role, reason: "background execution is disabled pending security prerequisites" };
  if (engine === "free" && !supervisedTrial && AUTONOMY_POLICY.execution.requireApprovedProviderForConfidentialCode) return { action: "pause", stage, role, reason: "free provider is not approved for confidential-code background execution" };
  const out = { action: "run", stage, role, engine, fallback: engine !== preferred, seat: STAGE_SEAT[stage] || "" };
  // Writing tests is authoring work: use the faster builder model. Verdicts (ai:qa, ai:review) stay on the reviewer model,
  // so the code is still judged by a different model than the one that wrote it. (2026-11-23: Quinn on the reviewer model
  // made 52 tool calls in 50 minutes and timed out on #42; the builder model averaged ~10 s per call on #37.)
  if (engine === "free") {
    const reviewerSeat = REVIEW_ROLES.includes(role) && stage !== "ai:tests";
    const catalog = resolveMultiProviderFallbackCatalog();
    const routePermittedForDataClass = r => {
      if (!r || typeof r !== "object") return false;
      if (r.zeroChargeVerified === false || r.paidFallback === true || r.termsVerified === false || r.privateOrCustomerData === true) return false;
      if (r.dataClass !== undefined && r.dataClass !== "public-source-and-synthetic-only") return false;
      if (dataClass !== "public-source-and-synthetic-only") return false;
      return true;
    };
    if (qualificationRoute) {
      if (!syntheticQualification || !workerRouting || dataClass !== "public-source-and-synthetic-only") {
        return {action:"pause",stage,role,reason:"Exact qualification routes require a canonical synthetic qualification."};
      }
      const effectiveBuilder = reviewerSeat ? builderModel : "";
      const exact = exactQualificationCandidate({
        requested: qualificationRoute, reviewerSeat, builderModel: effectiveBuilder,
        eligibleModels: workerRouting.eligibleModels || [], eligibleRoutes: workerRouting.eligibleRoutes || [], freeProviders
      });
      if (!exact) return {action:"pause",stage,role,reason:"Requested exact qualification route is unavailable, unverified or not independent."};
      out.free_model = exact;
      out.free_provider = exact.split("/")[0];
      out.free_model_role = reviewerSeat ? "independent-reviewer" : "builder";
      out.free_model_override_rejected = false;
      out.free_worker_candidates = [exact];
    } else if (workerRouting) {
      const rawRoutes = workerRouting.eligibleRoutes || [];
      if(!rawRoutes.length)return {action:"pause",stage,role,reason:"The current provider eligibility receipt must include exact qualified route metadata; model-name-only receipts cannot be routed."};
      const permittedRoutes = rawRoutes.filter(routePermittedForDataClass);
      const permittedSet = new Set(permittedRoutes.map(r => r.id));
      const permittedModels = (workerRouting.eligibleModels || []).filter(id =>
        rawRoutes.length ? permittedSet.has(id) : dataClass === "public-source-and-synthetic-only");
      const effectiveBuilder = builderModel;
      const selection=workerModelCandidates({
        stage,role,reviewerSeat,requestedModel:freeModel,settings:workerRouting.settings,
        eligibleModels:permittedModels,eligibleRoutes:permittedRoutes,builderModel:effectiveBuilder
      });
      const { candidates,overrideRejected }=selection;
      const availableCandidates=candidates.filter(candidate=>freeProviders[candidate.split("@")[0].split("/")[0]]===true);
      const selectedProvider=availableCandidates[0]?.split("@")[0].split("/")[0]||"";
      if(!availableCandidates.length) {
        return {action:"pause",stage,role,reason:selection.reason||"No qualified zero-charge route has the required provider credential available."};
      }
      out.free_model=availableCandidates[0];
      out.free_provider=selectedProvider;
      out.free_model_role=reviewerSeat ? "independent-reviewer" : "builder";
      out.free_model_override_rejected=overrideRejected;
      out.free_worker_candidates=availableCandidates;
      out.free_model_task_class=selection.taskClass;
      out.free_model_selection_source=selection.selectionSource;
    } else if (multiProviderFallback === true && (supervisedTrial === true || syntheticQualification === true || syntheticSmoke === true)) {
      const mp = chooseMultiProviderFreeRoute({
        reviewerSeat,
        builderModel,
        eligibleProviders: freeProviders,
        eligibleModels,
        requestedModel: freeModel,
      });
      out.free_model_override_rejected = mp.overrideRejected;
      if (!mp.selected) {
        return {
          action: "pause",
          stage,
          role,
          reason: reviewerSeat
            ? "Independent review requires an eligible different-family free model from the current provider receipt."
            : "No eligible zero-charge free provider route is available in the current provider receipt.",
        };
      }
      out.free_model = mp.selected;
      out.free_provider = mp.provider;
      out.free_model_family = mp.family;
      out.free_fallback_chain = mp.fallbackChain;
      out.free_fallback_used = mp.fallbackUsed;
      out.free_model_role = reviewerSeat ? "independent-reviewer" : "builder";
    } else if (legacyPolicyRouting === true) {
      const evaluation = supervisedTrial === true || syntheticQualification === true || (syntheticSmoke === true && stage === "ai:discovery");
      const { selected, overrideRejected } = choosePolicyModel({ reviewerSeat, evaluation, freeProviders, requestedModel: freeModel });
      out.free_model_override_rejected = overrideRejected;
      if (!selected) {
        return {
          action: "pause",
          stage,
          role,
          reason: reviewerSeat
            ? "Independent review requires an exact, qualified different-family free route and the actual builder model receipt."
            : "No approved free provider key is connected for the assigned agent seat."
        };
      }
      out.free_model = selected;
      out.free_provider = selected.split("/")[0];
      out.free_model_role = reviewerSeat ? "independent-reviewer" : "builder";
    } else {
      out.action="pause";
      out.reason="A current provider eligibility receipt with exact qualified routes is required. Legacy fixed-model routing is disabled for canonical workers.";
    }
  }
  const strategy = selectExecutionStrategy({engine:out.engine,stage:out.stage,model:out.free_model});
  Object.assign(out,{execution_strategy:strategy.id,strategy_context_mode:strategy.contextMode,strategy_task_class:strategy.taskClass,
    strategy_worker_max_turns:strategy.worker.maxTurns,strategy_worker_wall_seconds:strategy.worker.wallSeconds,
    strategy_worker_output_cap:strategy.worker.outputTokenCap,strategy_worker_review_output_cap:strategy.worker.embeddedReviewOutputTokenCap});
  return out;
}

// Focused brief for the ai:tests stage (writing locked acceptance tests). Product-agnostic: paths come from the
// product's .ai-org/manifest.json. Written after the first real run explored for 50 minutes and wrote nothing.
export function testsBrief(number) {
  return [
    "## This run: write the locked acceptance tests (stage `ai:tests`) — work in this order",
    "a. Read the approved contract (`docs/product/<slug>/ACCEPTANCE.md` on branch `ai/contract-<slug>`), relevant existing specs in the locked folder (`.ai-org/manifest.json` → `loop.lockedPaths`) as your pattern, and the test-support files that spec imports. Do not read dependency source code (`node_modules`), other PRs or unrelated app screens.",
    "b. Write a first version of `<locked folder>/<slug>.spec.ts` early and push it so nothing is lost: one test per AC ID, title starting with the ID. Speed never beats correctness: the run is only done when the gate in step d passes. Set up data through the test fixtures' existing in-page state exactly as the pattern spec does. Change NOTHING outside the locked folder — contract-lock rejects a contract PR that touches other files; if a fixture lacks something, list it in the PR body for Dev.",
    "c. Type-check (`npx tsc --noEmit`), then commit and push to the contract branch at once. Never push to `main`.",
    "   Before writing, learn the fixture's DEFAULT state: open the fixture file and note what data exists before any test changes it (for example a sample record that already triggers the feature or blocks an 'empty' state). Every test must start from a state the contract describes, so neutralise defaults the test does not want.",
    "   Code passed to `page.evaluate` / `addInitScript` runs in the browser: it cannot see variables from the test file unless you pass them as the argument.",
    "   To make a READ fail or stall (loading, error, offline ACs), intercept the network for that read (wrap `window.fetch` in an init script, or `page.route`). Fixture switches named for writes (save/create/record) do not affect reads.",
    "   A test that something is EXCLUDED (archived, ended, voided, due today…) must also add one genuinely counted case, so it fails today and proves the exclusion once the feature exists; an exclusion test that passes on today's app tests nothing. GUARD is only for behaviour the app already has and must keep (at most a quarter of the tests).",
    "   Read test output through the gate, not the raw log: long Playwright output is cut off in your tool results, so errors at the end (often the crashes) are invisible to you.",
    "   Start the file with `// NEW-HOOKS: a | b | /regex/` listing every new text, accessible name or testID the feature adds (the things your tests wait for). Put `// GUARD: <why>` above a test that already passes today on purpose, and `// RED-BECAUSE: <why>` above a test that fails on existing UI for a stated reason. Use stable testIDs or accessible names for new UI, and say which ones in the PR so Dev builds them.",
    "d. Run the spec with the gate, not by eye: `npx playwright test <spec> --reporter=json --timeout=20000 > /tmp/acc.json; node .ai-org-handbook/scripts/grade-acceptance.mjs --spec <spec> --report /tmp/acc.json --contract docs/product/<slug>/ACCEPTANCE.md --src src --md /tmp/gate.md`. It must print `Acceptance-test gate: PASS`. If it fails, fix the tests it names (crash, setup mistake, vacuous pass) and run it again. Never claim a result the gate did not print.",
    `e. Open the contract PR from the contract branch to \`main\` (or update it if it exists): apply PR label \`ai:contract\`, body starting \`Closes #${number}\`, then the full contents of /tmp/gate.md and fixture gaps for Dev. Do not change the issue stage label; the workflow owns that transition.`,
    "f. If the onboarding pack shows a challenger or CPTO verdict of CHANGES, fix every must-fix finding, answer each should-fix finding on the PR (fixed / disagree + why), re-run the gate and record it all in your handover.",
  ].join("\n");
}

// Focused brief for Dev on ai:build / ai:fix: run the locked spec first, change only what makes it pass, stop early when stuck.
export function buildBrief(number) {
  return [
    "## This run: make the locked acceptance tests pass (stage `ai:build` / `ai:fix`) — work in this order",
    "a. Read the issue, the contract (`docs/product/<slug>/ACCEPTANCE.md`) and the locked spec header (`// NEW-HOOKS:` lists exactly which texts / testIDs your UI must expose). Run the locked spec once BEFORE changing code to see the starting failures (`npx playwright test <spec> --reporter=line --timeout=20000`).",
    "b. Fix one group of failing tests at a time, re-running only the spec. Never edit, skip or weaken anything in the locked folder. If a test looks wrong, stop and comment on the issue with the exact test, the assertion and why — the loop sends it back to Quinn; do not work around it.",
    "c. Test-support fixtures outside the locked folder may be extended when the spec needs data they cannot serve (say so in the PR).",
    "d. Commit and push to your build branch after every group that turns green, so progress is never lost. Before 35 minutes have passed, open (or update) the PR even if some tests still fail, with a table of which AC IDs pass and which fail and why, and label it `ai:qa` only when all pass; otherwise leave it unlabelled and comment on the issue.",
    `e. Done = the locked spec and \`npm run check\` pass; quote both result lines in the PR (base = the contract branch, body starting \`Closes #${number}\`).`,
  ].join("\n");
}

// AI Org v3: every run starts from the onboarding pack and ends with a validated handover packet.
export function onboardingRules(number, { toolMode = "standard", featureSlug = "", stage = "", role = "", qualificationMode = false } = {}) {
  const suppressVerdict = toolMode === "readonly" && qualificationMode;
  const rules = [
    "## Onboarding and handover (every run)",
    "- Read the onboarding pack first; it already contains your role card, RACI, role lessons, relevant product memory, current feature context and task. Read the exact relevant sources whenever the pack is incomplete, excerpted or ambiguous; avoid unrelated handovers.",
    "- For large handbooks and policy files, use targeted grep/sed excerpts; do not load entire files unless the task explicitly requires a full audit. Consult only the relevant section of the AI Org Founder Operating Charter when a policy decision requires it.",
    "- Use .ai-org-handbook/standards/FOUNDER_RESPONSE.md only when writing a founder-facing report; do not load it for routine engineering work.",
    "- If a required role or policy source is absent, stop and report the exact missing path; do not invent or silently substitute.",
    "- Use the Founder Dashboard standard only for substantive operating reviews, scheduled reports, milestone summaries and readiness assessments.",
    "- Founder-facing reports must use plain English for technical explanations or evidence-led blocker reports. Do not claim delivery to a founder conversation unless the actual artifact or link is verified.",
    "- At onboarding, meaningful milestones, repeated failures, environment or model changes, and before ending, assess context only from available measurements, progress, repeated work, decisions, dependencies, and risks. Record CONTINUE / COMPACT / SWITCH / ESCALATE; never claim unsupported context metrics or actions.",
    "- The compact onboarding pack is embedded below in this initial prompt. Read it completely; it contains the current task context and the latest handovers and an index of all feature handovers. Do not attempt to access `/tmp/onboarding.md`; open relevant canonical sources when necessary.",
    toolMode === "readonly"
      ? (suppressVerdict ? "- Keep intermediate analysis private; return only the single required QUALIFICATION_JSON line." : "- Keep intermediate analysis private; provide the complete evidence-led report (verdict first for review); preserve every material finding and unresolved obligation, not private reasoning traces.")
      : "- Plan silently: goal, constraints, known traps, boundaries and proof. Then execute the required tools and persist your stage deliverables in the same invocation. Do not end with an Understanding recap, plan or promise. Report only completed evidence or a specific blocker after acting.",
    "- Put lessons that would help future features under `## Memory proposals` (fact + evidence). Never edit `docs/ai-memory/` directly; Arjun merges approved memory.",
  ];
  if (toolMode === "readonly") {
    rules.push(suppressVerdict
      ? "- Qualification runs never create handover packets or write files; output only the QUALIFICATION_JSON line."
      : "- Read-only tasks never create handover packets or write files; return findings as final assistant text for workflow publication.");
  } else if (featureSlug) {
    rules.push(`- Hand over through the validated packet and a comment on #${number}; include checkpoint persistence evidence or state that persistence was unavailable, measured resources or their unavailability, the lifecycle action, and the exact next action.`);
  } else {
    rules.push("- No valid feature slug is assigned; do not create a handover packet or write under docs/product/_none_.");
  }
  return rules.join("\n");
}
// Quinn-Challenger: attacks the author's tests on a different model; must not rewrite them.
export function challengeBrief(number) {
  return [
    "## This run: challenge the locked acceptance tests (stage `ai:tests-review`, seat: challenger) — you did NOT write them",
    "a. Read the contract, the spec on the contract branch, the gate report on the contract PR and the author's handover.",
    "b. Attack the tests with this checklist, citing test titles and lines: (1) every AC fully checked, including every number, text, order and state the AC names; (2) fixture defaults or setup traps that make a test fail or pass for the wrong reason; (3) tests that would still pass if the feature were built wrong (hard-coded counts, totals not checked, exclusions without a counted control); (4) loading / error / offline / large-data ACs really exercise reads; (5) new hooks declared in NEW-HOOKS match what the tests wait for; (6) anything the contract says that no test checks.",
    "c. Run the spec once with the gate (same command as the author) to confirm the report.",
    `d. Comment on the contract PR, starting \`[Quinn — QA Specialist, challenger]\`, with \`Verdict: APPROVE\` or \`Verdict: CHANGES\`, then a table: finding · test · severity (must-fix / should-fix) · evidence. Do NOT edit the spec or change issue stage labels; the workflow owns transitions.`,
  ].join("\n");
}
// Arjun (AI CPTO) signs off — this is the accountable seat, so no step depends on any outside chat.
export function signoffBrief(number) {
  return [
    "## This run: sign off the locked acceptance tests (stage `ai:tests-signoff`, seat: accountable)",
    "a. Read the contract, the gate report, the challenger's verdict and the author's answers/handover.",
    "b. Decide each open disagreement on the evidence (run the spec if needed). You may not approve if the gate is not PASS on the head commit or any must-fix finding is unresolved.",
    "c. Review `## Memory proposals` in all handovers: copy the ones that are true, general and evidenced into `docs/ai-memory/` (or `org/lessons/<role>.md` in the AI Org if product-agnostic, as an issue there), with the evidence link; reject the rest with a reason.",
    `d. Comment on the contract PR starting \`[Arjun — AI CPTO]\` with \`Verdict: APPROVE\` or \`Verdict: CHANGES\`. If a founder decision is required, include \`Next stage: ai:founder-decision\`, options and one Recommended choice in the comment. Do not change issue stage labels; the workflow owns transitions.`,
  ].join("\n");
}

// Concise, role-specific quality methods. These are checks, not permissions.
// The task scope, locked acceptance criteria, and workflow-owned transitions still win.
const ROLE_QUALITY_METHOD = Object.freeze({
  "maya-ai-pm": "Identify the user's problem and success measure; separate evidence from assumptions; compare alternatives; cover negative and edge cases; define observable acceptance criteria, and escalate only a material strategy decision.",
  "arjun-cpto": "Compare viable options (including no change); choose the simplest reversible architecture; specify invariants, interfaces, access boundaries, failure modes, migration/rollback, test strategy and dependency order.",
  "kiran-pjm-a": "Select only ready work; check dependencies, risk, capacity and conflicting file/interface/data scopes; assign one accountable owner and acceptance evidence per task; replan stuck work without duplicate dispatch.",
  "leela-pjm-b": "Select only ready work; check dependencies, risk, capacity and conflicting file/interface/data scopes against Lane A; assign one accountable owner and acceptance evidence; defer conflicts rather than overwrite work.",
  "iris-design": "Map the complete user journey and loading, empty, error, offline, permission and success states; check accessibility, responsive layout, existing components, copy and recovery from mistakes.",
  "dev-coder": "Reproduce the failing acceptance case first; make the smallest scoped change; test negative and regression cases; inspect the exact diff and executed results; never weaken locked tests.",
  "tara-database": "Check data invariants, cross-tenant authorization, concurrency, indexing and migration compatibility; require synthetic fixtures, negative access tests and a tested rollback or safe forward recovery.",
  "ravi-integration": "Verify external contract and inputs; cover auth, timeout, malformed responses, rate limits, retries and idempotency; keep credentials out of artifacts; prove failure and recovery with isolated tests.",
  "quinn-qa": "Map every acceptance criterion to a non-vacuous test; validate correct red before implementation, then green; attack boundary, access and failure states; separate author and challenger; record evidence for the actual revision.",
  "rex-reviewer": "Challenge correctness against the contract and exact diff; look for security, concurrency, resilience, scope and weak tests; reproduce material flaws where authorized; give a clear verdict and severity with evidence.",
  "sam-release": "Check exact revision, required CI and independent verdict; verify authorized rollout, smoke, health and rollback/disable evidence; distinguish merged, deployed, founder-ready and released; stop if any release gate lacks proof.",
});

// Stage-specific pinned Superpowers methods; scope and founder charter still win.
const STAGE_METHOD_POLICY = JSON.parse(readFileSync(new URL("../governance/STAGE_METHODS.json", import.meta.url), "utf8"));
export const STAGE_SUPERPOWERS = Object.freeze(Object.fromEntries(
  Object.entries(STAGE_METHOD_POLICY.stages).map(([stage, entry]) => [stage, entry.skill])
));

export function buildPrompt({ agent, number, isPR, repo, stage = "", toolMode = "standard", featureSlug = "", executionStrategy = null, docsFolder = DEFAULT_PRODUCT_DOCS_FOLDER, qualificationMode = false }) {
  const kind = isPR ? "pull request" : "issue";
  const cli = isPR ? "gh pr" : "gh issue";
  const extra = agent.slug === "maya-ai-pm" ? " and `.ai-org-handbook/playbooks/ai-pm.md` and `.ai-org-handbook/playbooks/feature-contract.md`" : agent.slug === "quinn-qa" ? " and `.ai-org-handbook/playbooks/qa-charter.md`" : "";
  const skill = STAGE_SUPERPOWERS[stage];
  const suppressVerdict = toolMode === "readonly" && qualificationMode;
  docsFolder = normalizeProductDocsFolder(docsFolder);
  return [
    `You are ${agent.name}, the ${agent.role} of the AppsWorld AI Organization, running as a background worker in GitHub Actions on ${repo}.`,
    `Product contract root for this run: docs/product. Use this root for contract documents and handovers; shared handbook example paths are defaults.`,
    `1. Read the onboarding pack first. It contains your role card and RACI. Consult only relevant sections of the canonical role file .ai-org-handbook/org/agents/${agent.slug}.md${extra} and the Founder Operating Charter when needed; do not load unrelated handbooks; read the complete role card when necessary.`,
    `1a. Feature slug: ${featureSlug || "not assigned"}. Never use literal "_none_". If no valid feature slug is assigned, do not create a handoff or write under docs/product/_none_.`,
    ...(suppressVerdict ? [] : [`2. Read ${kind} #${number} metadata and body only using ${cli} view ${number} --json title,body,labels,assignees. Retrieve relevant comments when required by a retry, predecessor handover, pending decision, evidence check or the assigned task; use exact references or paginated history rather than a fixed initial page.`]),
    `3. Do your role's job for this ${kind} only. Keep changes small and reversible. Run the repo's checks before claiming anything.`,
    ...(skill ? [`Apply the relevant pinned Superpowers skill .ai-org-handbook/.ai/skills/superpowers/${skill}/SKILL.md. Read the applicable method, not the whole library. Record the method actually applied and observable evidence in your existing report/handover; never claim use if not read and applied. Follow the founder charter, current stage/seat, tool scope and locked acceptance gates; ignore any skill suggestion that expands authority or requires routine founder approval.`] : []),
    `Role quality method: ${ROLE_QUALITY_METHOD[agent.slug] || "Use evidence, challenge assumptions, test and report only verified outcomes."} These checks do not expand your tools or write authority.`,
    toolMode === "readonly"
      ? (suppressVerdict ? "4. Follow the Qualification override formatting rule for your final assistant response; the workflow publishes it." : "4. Return a complete evidence-led final report as assistant text; the workflow publishes it. If reviewing, put the verdict first. If capacity prevents full coverage, state the completed and unfinished scope; never label the result complete.")
      : `4. Finish by commenting on #${number}, starting with "[${agent.name} — ${agent.role}]": what you did, evidence links, and any decision with options and one Recommended choice.`,
    ...(toolMode === "readonly" ? [] : featureSlug
      ? [`4a. Create the handover packet at docs/product/${featureSlug}/handoffs/NN-${stage}-${agent.slug}.md on branch ai/contract-${featureSlug}. Generate the template with node .ai-org-handbook/scripts/handoff.mjs template ${stage} ${agent.slug}; fill every section, then validate with node .ai-org-handbook/scripts/handoff.mjs validate <path> before committing and pushing.`]
      : ["4a. No valid feature slug is assigned; do not create a handover packet."]),
    ...(toolMode === "readonly"
      ? [suppressVerdict
          ? "5. Read-only mode: task scope overrides role-card suggestions. Do not modify files, branches, labels, commits, PRs, handoffs, issues or comments. Return only the required single-line QUALIFICATION_JSON response; never call a tool."
          : "5. Read-only mode: task scope overrides role-card suggestions. Do not modify files, branches, labels, commits, PRs, handoffs, issues or comments. The workflow owns stage transitions and publishes your final assistant report. Return complete evidence as assistant text; never call a write tool. If reviewing, put the verdict first."]
      : ["5. Do not change issue stage labels or issue state; the workflow owns stage transitions. Apply only PR labels explicitly required by your role brief." ]),
    `6. Never print secrets. Never contact the founder except through ai:founder-decision or ai:founder-test issues.`,
    ...(executionStrategy ? ["", strategyPrompt(executionStrategy)] : []),
    "", onboardingRules(number, { toolMode, featureSlug, stage, role: agent.slug, qualificationMode }),
    ...(toolMode !== "readonly" && ["ai:review", "ai:tests-review", "ai:tests-signoff"].includes(stage) ? [
      "If the product manifest configures loop.aiVerdictReviewerIds, use the assigned review account. Post the verdict directly on the reviewed PR after pushing your handover. Include a standalone HTML comment in the form <!-- ai-org:reviewed-commit SHA --> using the full SHA you actually reviewed. Confirm it is still the PR head before posting.",
    ] : []),
    ...(toolMode !== "readonly" && stage === "ai:tests" ? ["", testsBrief(number)] : []),
    ...(toolMode !== "readonly" && stage === "ai:tests-review" ? ["", challengeBrief(number)] : []),
    ...(toolMode !== "readonly" && stage === "ai:tests-signoff" ? ["", signoffBrief(number)] : []),
    ...(toolMode !== "readonly" && (stage === "ai:build" || stage === "ai:fix") && !isPR ? ["", buildBrief(number)] : []),
    ...(toolMode !== "readonly" ? ["", renderCapabilityPackPrompt(selectCapabilityPacks({ role: agent.slug, stage }))] : []),
  ].filter((line, idx, arr) => !(line === "" && arr[idx - 1] === "")).join("\n").replaceAll(/docs\/product(?=\/|\.)/g, docsFolder);
}

export function routeWithUserOptions({
  labels = [],
  body = "",
  isPR = false,
  routes = [],
  userOptions = {},
  builderRoute = null,
  dataClass = "public-source-and-synthetic-only",
} = {}) {
  const stage = STAGE_ORDER.find((s) => labels.includes(s));
  if (!stage) return { action: "skip", reason: "no ai:* stage label" };
  if (NO_AGENT.includes(stage)) return { action: "skip", stage, reason: `${stage} waits for a founder or a project manager` };

  let role = STAGE_ROLE[stage];
  if (stage === "ai:build" || stage === "ai:fix") {
    const owner = (body.match(/^\s*Owner:\s*(\w+)/im) || [])[1]?.toLowerCase();
    if (owner === "tara") role = "tara-database";
    if (owner === "ravi") role = "ravi-integration";
  }

  const selection = selectIntelligentModel({
    role,
    stage,
    routes,
    userOptions,
    builderRoute,
    dataClass,
  });

  if (!selection.ok || !selection.selected) {
    return { action: "pause", stage, role, seat: STAGE_SEAT[stage] || "", reason: selection.reason };
  }

  return {
    action: "run",
    stage,
    role,
    seat: STAGE_SEAT[stage] || "",
    engine: selection.selected.engine || "free",
    provider: selection.selected.provider,
    model: selection.selected.id,
    modelFamily: selection.selected.modelFamily || "",
    billingMode: selection.selected.billingMode || "free-zero-charge",
    fallbackChain: selection.fallbackChain.map((r) => r.id),
    overridden: Boolean(selection.overridden),
    breaksIndependence: Boolean(selection.breaksIndependence),
    reason: selection.reason,
  };
}

export const PAUSE_MARKER = "<!-- ai-org:paused -->";
export function pauseComment({ agent, stage, reason = "" }) {
  if (reason === STANDARD_EXECUTION_HOLD_REASON) {
    return `${PAUSE_MARKER}\n**[${agent.name} — ${agent.role}] Paused.** ${reason} The item at ${stage} remains queued; it cannot advance until the controller gate is independently verified.`;
  }
  return `${PAUSE_MARKER}\n**[${agent.name} — ${agent.role}] Paused.** This item is at ${stage}, but no approved free engine or usable free quota is available. Paid engines and paid fallback are disabled.\n\nThe task remains queued until the free route is available. Nothing is lost.`;
}

// ---- CLI ----
if (isMain(import.meta.url)) {
  const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : undefined; };
  const labels = (arg("labels") || "").split(",").map((s) => s.trim()).filter(Boolean);
  const bodyFile = arg("body-file");
  const isPR = process.argv.includes("--pr");
  const toolMode = arg("tool-mode") || "standard";
  const qualificationFixture = process.env.QUALIFICATION_FIXTURE || "";
  const workerEligibilityFile=process.env.AI_ORG_WORKER_ELIGIBILITY_FILE;
  const workerRouting=workerEligibilityFile && existsSync(workerEligibilityFile)
    ? (() => { const receipt=JSON.parse(readFileSync(workerEligibilityFile,"utf8")); return {
        eligibleModels:receipt.eligibleModels || receipt.routeIds || [],
        eligibleRoutes:receipt.eligibleRoutes || [],
        settings:JSON.parse(process.env.AI_ORG_FREE_MODEL_ROUTING || "{}")
      }; })()
    : null;
  const r = route({
    runtimeMode: toolMode, workerRouting,qualificationRoute:process.env.QUALIFICATION_ROUTE || "",labels, isPR, body: bodyFile && existsSync(bodyFile) ? readFileSync(bodyFile, "utf8") : "",
    freeModel: process.env.FREE_MODEL_OVERRIDE || "", supervisedTrial: process.env.SUPERVISED_SYNTHETIC_TRIAL === "1",
    dataClass: process.env.AI_ORG_DATA_CLASS || "public-source-and-synthetic-only",
    // The dedicated manual smoke workflow validates the issue title and read-only stage before routing.
    // An ordinary labelled issue, even read-only, is not a supervised NVIDIA evaluation.
    syntheticSmoke: toolMode === "readonly" && arg("repo") === "appsworld2027/parent-plus-ai-org" &&
      process.env.GITHUB_WORKFLOW === "Free-provider agent smoke test" && process.env.GITHUB_EVENT_NAME === "workflow_dispatch",
    syntheticQualification: toolMode === "readonly" && arg("repo") === "appsworld2027/parent-plus-ai-org" &&
      process.env.GITHUB_WORKFLOW === "Role qualification (synthetic, read only)" && process.env.GITHUB_EVENT_NAME === "workflow_dispatch" &&
      /^[a-z]+-(?:(?:edge|adversarial)-)?v[1-9][0-9]*$/.test(qualificationFixture),
    engines: { free: process.env.ENGINE_FREE === "true" },
    freeProviders: (() => {
      const eligibility=workerEligibilityFile&&existsSync(workerEligibilityFile)?JSON.parse(readFileSync(workerEligibilityFile,"utf8")):{};
      const credentials=JSON.parse(process.env.AI_ORG_PROVIDER_CREDENTIALS||"{}");
      if(!credentials||typeof credentials!=="object"||Array.isArray(credentials))throw Error("Invalid provider credential map");
      const providers={};
      for(const route of eligibility.eligibleRoutes||[]) {
        const key=credentials[route.provider]||(route.provider==="groq"?process.env.GROQ_API_KEY:"");
        if(route.apiKeyRequired===false||(typeof key==="string"&&key.length>0))providers[route.provider]=true;
      }
      return providers;
    })(),
  });
  const out = { ...r };
  if (r.role) {
    const agent = agentInfo(r.role);
    Object.assign(out, { agent_name: agent.name, agent_role: agent.role, model: agent.model });
    if (r.action === "run") out.prompt = buildPrompt({ agent, number: arg("number"), isPR, repo: arg("repo"), stage: r.stage, toolMode, featureSlug: process.env.FEATURE_SLUG || "", docsFolder: readProductDocsFolder(), executionStrategy: selectExecutionStrategy({engine:r.engine,stage:r.stage,model:r.free_model}), qualificationMode: toolMode === "readonly" && Boolean(qualificationFixture) });
    if (r.action === "pause") out.pause_comment = pauseComment({ agent, stage: r.stage, reason: r.reason });
  }
  console.log(JSON.stringify({ ...out, prompt: out.prompt ? "(set)" : undefined, pause_comment: out.pause_comment ? "(set)" : undefined }));
  if (process.env.GITHUB_OUTPUT) {
    for (const [k, v] of Object.entries(out)) {
      if (v === undefined) continue;
      const d = `EOF_${Math.random().toString(36).slice(2)}`;
      appendFileSync(process.env.GITHUB_OUTPUT, `${k}<<${d}\n${v}\n${d}\n`);
    }
  }
}
