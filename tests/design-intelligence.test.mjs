import test from "node:test";
import assert from "node:assert/strict";
import { validateDesignPackage, evaluateBrowserRenderedUI } from "../scripts/design-intelligence.mjs";

test("design-intelligence: enforces full UX system, all 6 UI states, and browser-rendered validation", async () => {
  const incomplete = validateDesignPackage({ prototype: { entryUrlOrHtml: "<div>hi</div>" } });
  assert.equal(incomplete.ok, false);
  assert.ok(incomplete.issues.length >= 6);

  const valid = validateDesignPackage({
    userJourneys: ["Create reminder -> retry offline -> sync"],
    informationArchitecture: { nav: ["Home", "Reminders", "Settings"] },
    wireframes: ["inbox-wireframe.svg"],
    prototype: { entryUrlOrHtml: "http://127.0.0.1:4173/prototype" },
    designSystem: {
      typography: { body: "16px/24px", heading: "24px/32px" },
      spacing: { unit: 4, scale: [4, 8, 12, 16, 24] },
      colorTokens: { bg: "#FFFFFF", fg: "#111827", accent: "#2563EB" },
      components: ["Button", "ReminderCard", "EmptyState"],
    },
    responsiveBreakpoints: { mobile: "390px", tablet: "768px", desktop: "1280px" },
    accessibility: { keyboardNavigation: true, screenReaderLandmarks: true, minContrastRatio: 4.8 },
    interactionAndMotion: { reducedMotionFallback: true, focusTransitionMs: 120 },
    uiStates: {
      loading: "Skeleton cards",
      empty: "No reminders yet + Add CTA",
      error: "Inline retry banner",
      offline: "Queued locally badge",
      permissionDenied: "Read-only notice",
      success: "Toast + updated list",
    },
  });
  assert.equal(valid.ok, true);

  const browserPass = await evaluateBrowserRenderedUI({
    url: "http://127.0.0.1:4173/prototype",
    requiredTexts: ["Reminders"],
    browserRunner: async () => ({
      status: 200,
      textContent: "Reminders list",
      consoleErrors: [],
      failedRequests: [],
      a11yViolations: [],
      horizontalOverflow: false,
      screenshotBuffer: Buffer.from("frame-v1"),
    }),
  });
  assert.equal(browserPass.ok, true);
  assert.equal(browserPass.viewports.length, 2);

  // Detect accessibility + console + visual regression defect
  const browserFail = await evaluateBrowserRenderedUI({
    url: "http://127.0.0.1:4173/prototype",
    visualBaselines: { desktop: browserPass.viewports[0].visualDiff.currentHash },
    browserRunner: async ({ viewport }) => ({
      status: 200,
      textContent: "Reminders",
      consoleErrors: viewport.name === "mobile" ? ["TypeError: x"] : [],
      a11yViolations: viewport.name === "desktop" ? ["button-name missing"] : [],
      horizontalOverflow: viewport.name === "mobile",
      screenshotBuffer: Buffer.from("frame-changed"),
    }),
  });
  assert.equal(browserFail.ok, false);
  assert.ok(browserFail.defects.some((d) => d.includes("visual regression")));
  assert.ok(browserFail.defects.some((d) => d.includes("horizontal overflow")));
});
