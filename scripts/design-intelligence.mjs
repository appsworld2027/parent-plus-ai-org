// Design & Browser-Rendered UX Intelligence Engine for Iris (P0-D).
import { createHash } from "node:crypto";

const sha256 = (x) => createHash("sha256").update(x).digest("hex");

export const REQUIRED_UI_STATES = Object.freeze([
  "loading",
  "empty",
  "error",
  "offline",
  "permissionDenied",
  "success",
]);

export function validateDesignPackage(pkg = {}) {
  const issues = [];
  if (!Array.isArray(pkg.userJourneys) || pkg.userJourneys.length < 1) issues.push("userJourneys required");
  if (!pkg.informationArchitecture || typeof pkg.informationArchitecture !== "object") issues.push("informationArchitecture required");
  if (!Array.isArray(pkg.wireframes) || pkg.wireframes.length < 1) issues.push("wireframes required");
  if (!pkg.prototype || !pkg.prototype.entryUrlOrHtml) issues.push("high-fidelity prototype required");

  const ds = pkg.designSystem || {};
  if (!ds.typography || !ds.spacing || !ds.colorTokens || !Array.isArray(ds.components) || ds.components.length < 1) {
    issues.push("designSystem must define typography, spacing, colorTokens, and components");
  }

  const resp = pkg.responsiveBreakpoints || {};
  if (!resp.mobile || !resp.desktop) issues.push("responsiveBreakpoints must cover mobile and desktop");

  const a11y = pkg.accessibility || {};
  if (a11y.keyboardNavigation !== true || a11y.screenReaderLandmarks !== true || (a11y.minContrastRatio ?? 0) < 4.5) {
    issues.push("accessibility must confirm keyboardNavigation, screenReaderLandmarks, and >= 4.5:1 contrast");
  }

  if (!pkg.interactionAndMotion || typeof pkg.interactionAndMotion !== "object") {
    issues.push("interactionAndMotion specification required");
  }

  const states = pkg.uiStates || {};
  for (const st of REQUIRED_UI_STATES) {
    if (!states[st]) issues.push(`uiStates.${st} missing`);
  }

  return { ok: issues.length === 0, issues };
}

export function compareVisualBaseline({ baselineHash = "", currentBuffer } = {}) {
  if (!Buffer.isBuffer(currentBuffer)) throw new Error("currentBuffer must be a Buffer");
  const currentHash = sha256(currentBuffer);
  if (!baselineHash) {
    return { status: "baseline-recorded", matched: true, baselineHash: currentHash, currentHash };
  }
  return {
    status: baselineHash === currentHash ? "matched" : "visual-regression-detected",
    matched: baselineHash === currentHash,
    baselineHash,
    currentHash,
  };
}

export async function evaluateBrowserRenderedUI({
  url,
  browserRunner,
  viewports = [
    { name: "desktop", width: 1280, height: 800 },
    { name: "mobile", width: 390, height: 844 },
  ],
  visualBaselines = {},
  requiredTexts = [],
} = {}) {
  if (typeof browserRunner !== "function") {
    throw new Error("Real browserRunner capability is required for browser-rendered UI evaluation");
  }
  const viewportResults = [];
  const defects = [];

  for (const vp of viewports) {
    const res = await browserRunner({ url, viewport: vp });
    const consoleErrors = Array.isArray(res?.consoleErrors) ? res.consoleErrors : [];
    const failedRequests = Array.isArray(res?.failedRequests) ? res.failedRequests : [];
    const a11yViolations = Array.isArray(res?.a11yViolations) ? res.a11yViolations : [];
    const horizontalOverflow = Boolean(res?.horizontalOverflow);
    const bodyText = String(res?.textContent || "");

    for (const err of consoleErrors) defects.push(`${vp.name}: console error: ${err}`);
    for (const req of failedRequests) defects.push(`${vp.name}: failed request: ${req}`);
    for (const v of a11yViolations) defects.push(`${vp.name}: accessibility violation: ${v}`);
    if (horizontalOverflow) defects.push(`${vp.name}: horizontal overflow detected`);
    for (const reqText of requiredTexts) {
      if (!bodyText.includes(reqText)) defects.push(`${vp.name}: missing expected UI text '${reqText}'`);
    }

    let visualDiff = null;
    if (res?.screenshotBuffer) {
      visualDiff = compareVisualBaseline({
        baselineHash: visualBaselines[vp.name] || "",
        currentBuffer: res.screenshotBuffer,
      });
      if (!visualDiff.matched) {
        defects.push(`${vp.name}: visual regression detected (${visualDiff.baselineHash} -> ${visualDiff.currentHash})`);
      }
    }

    viewportResults.push({
      viewport: vp.name,
      status: res?.status ?? 200,
      consoleErrorCount: consoleErrors.length,
      a11yViolationCount: a11yViolations.length,
      horizontalOverflow,
      visualDiff,
    });
  }

  return {
    ok: defects.length === 0,
    url,
    viewports: viewportResults,
    defects,
  };
}
