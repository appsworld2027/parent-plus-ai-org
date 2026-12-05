// Fail closed unless the workflow is the first authorized dispatch on exact main.
import { execFileSync } from "node:child_process";

const e = process.env;
const validSha = value => /^[a-f0-9]{40}$/.test(value ?? "");
const validRunId = value => /^[1-9][0-9]{0,19}$/.test(value ?? "");
let checkoutSha = "";
try { checkoutSha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); }
catch { /* reported as a generic context rejection below */ }

if (!validRunId(e.RUN_ID) || e.RUN_ID !== e.EXPECTED_RUN_ID ||
    !validSha(e.SOURCE_SHA) || e.SOURCE_SHA !== e.EXPECTED_SOURCE_SHA ||
    checkoutSha !== e.SOURCE_SHA ||
    e.RUN_ATTEMPT !== "1" || e.RUN_ATTEMPT !== e.EXPECTED_RUN_ATTEMPT ||
    e.REPOSITORY !== "appsworld2027/parent-plus-ai-org" || e.REF !== "refs/heads/main" ||
    e.ACTOR !== "appsworld2027" || e.TRIGGERING_ACTOR !== "appsworld2027") {
  console.error("Q-001 rejected: dispatch identity, actor, main ref, source SHA, or first-attempt check failed");
  process.exitCode = 1;
} else {
  console.log("Q-001 dispatch identity verified");
}
