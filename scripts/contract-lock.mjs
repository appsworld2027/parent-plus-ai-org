#!/usr/bin/env node
// contract-lock — enforces AGENTS.md §7A rule 4 ("locked goalposts").
// A build/fix PR may not touch locked acceptance tests; a contract PR (label ai:contract)
// may contain only the contract docs and its tests; a delivery PR (label ai:delivery = contract + merged build,
// the final stacked PR) may contain app code, but its locked tests must be exactly those of its contract commit
// and no build commit may have touched them; no PR may skip or focus tests.
import { DEFAULT_PRODUCT_DOCS_FOLDER, normalizeProductDocsFolder, resolveProductDocsFolder } from "./product-docs.mjs";
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { realpathSync } from "node:fs";

// True when this file is the program being run (also through symlinked paths such as a mounted handbook).
function isMain(url) { try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(url)); } catch { return false; } }

export const DEFAULT_LOCKED_PATHS = ["tests/acceptance/"];
export const CONTRACT_DOC_PATHS = ["docs/product/", "docs/ai-memory/"];
const contractDocPaths = docsFolder => [`${normalizeProductDocsFolder(docsFolder)}/`, "docs/ai-memory/"]; // contract docs, handovers, CPTO-approved memory
const SKIP_PATTERNS = [
  /\b(?:it|test|describe)\.(?:skip|only|fixme|todo)\s*\(/,
  /\bx(?:it|test|describe)\s*\(/,
];
const TEST_FILE = /(\.(test|spec)\.[cm]?[jt]sx?$)|(^|\/)(e2e|tests?|__tests__)\//;

// Patterns that indicate a false/tautological assertion (added lines)
const FALSE_ASSERTION_PATTERNS = [
  /\bassert\.ok\(\s*true\s*\)/,
  /\bassert\.strictEqual\(\s*([^,]+)\s*,\s*\1\s*\)/,
  /\bassert\.deepStrictEqual\(\s*([^,]+)\s*,\s*\1\s*\)/,
  /\bexpect\(\s*true\s*\)\s*\.\s*toBe\(\s*true\s*\)/,
  /\bexpect\(\s*([^)]+)\s*\)\s*\.\s*toBe\(\s*\1\s*\)/,
  /\bexpect\(\s*([^)]+)\s*\)\s*\.\s*toEqual\(\s*\1\s*\)/,
  /\bassert\.equal\(\s*([^,]+)\s*,\s*\1\s*\)/,
];

// Patterns that indicate a meaningful assertion (removed lines - heuristic)
const MEANINGFUL_ASSERTION_PATTERNS = [
  /\bassert\.(?:equal|strictEqual|deepEqual|deepStrictEqual|notEqual|notStrictEqual|notDeepEqual|notDeepStrictEqual)\s*\(/,
  /\bexpect\([^)]+\)\s*\.\s*(?:toBe|toEqual|toStrictEqual|toMatch|toContain|toHaveLength|toBeGreaterThan|toBeLessThan|toBeTruthy|toBeFalsy|toBeNull|toBeUndefined|toBeDefined|toThrow|toMatchObject|toHaveProperty)\s*\(/,
  /\bassert\.(?:ok|fail|ifError|doesNotThrow|throws|rejects|doesNotReject)\s*\(/,
];

// Patterns that indicate assertion weakening (removed strong, added weak)
const WEAKENING_PATTERNS = {
  removed: [
    /\bassert\.(?:equal|strictEqual|deepEqual|deepStrictEqual)\s*\(/,
    /\bexpect\([^)]+\)\s*\.\s*(?:toBe|toEqual|toStrictEqual)\s*\(/,
  ],
  added: [
    /\bassert\.ok\s*\(/,
    /\bexpect\([^)]+\)\s*\.\s*toBeTruthy\s*\(/,
    /\bexpect\([^)]+\)\s*\.\s*toBeFalsy\s*\(/,
  ],
};

const under = (path, prefixes) => prefixes.some((p) => path.startsWith(p));

// changes: [{ status, path }]; addedLines: { [path]: string[] }; removedLines: { [path]: string[] }; labels: string[]
// commits: [{ sha, files: string[] }] non-merge commits base..HEAD, newest first (delivery PRs only).
// lockedDrift: locked files that differ between the newest contract commit and HEAD (delivery PRs only).
export const isContractCommit = (files, lockedPaths, docsFolder = DEFAULT_PRODUCT_DOCS_FOLDER) =>
  files.length > 0 && files.some((f) => under(f, lockedPaths)) && files.every((f) => under(f, lockedPaths) || under(f, contractDocPaths(docsFolder)));

function checkAssertionIntegrity(addedLines, removedLines, path, lockedPaths) {
  const violations = [];
  const isTestFile = TEST_FILE.test(path) || under(path, lockedPaths);
  if (!isTestFile) return violations;

  const added = (addedLines[path] || []).join("\n");
  const removed = (removedLines[path] || []).join("\n");

  // 1. Detect false/tautological assertions in added lines
  for (const pattern of FALSE_ASSERTION_PATTERNS) {
    if (pattern.test(added)) {
      violations.push(`False/tautological assertion added in ${path} (independent review needed)`);
      break;
    }
  }

  // 2. Detect removal of meaningful assertions
  let hadMeaningfulAssertion = false;
  for (const pattern of MEANINGFUL_ASSERTION_PATTERNS) {
    if (pattern.test(removed)) {
      hadMeaningfulAssertion = true;
      break;
    }
  }
  if (hadMeaningfulAssertion) {
    // Check if a weakening pattern is present (strong removed, weak added)
    let weakeningDetected = false;
    for (const rp of WEAKENING_PATTERNS.removed) {
      if (rp.test(removed)) {
        for (const ap of WEAKENING_PATTERNS.added) {
          if (ap.test(added)) {
            weakeningDetected = true;
            break;
          }
        }
        if (weakeningDetected) break;
      }
    }
    if (weakeningDetected) {
      violations.push(`Assertion weakened in ${path} (independent review needed)`);
    } else {
      violations.push(`Meaningful assertion removed in ${path} (independent review needed)`);
    }
  }

  return violations;
}

function checkPackageJsonThresholds(addedLines, removedLines, path) {
  const violations = [];
  if (path !== "package.json") return violations;

  const added = (addedLines[path] || []).join("\n");
  const removed = (removedLines[path] || []).join("\n");

  // Look for coverageThreshold changes in jest config
  // Heuristic: detect removal or lowering of branch/line/function/statement thresholds
  const thresholdKeys = ["branches", "lines", "functions", "statements"];
  for (const key of thresholdKeys) {
    // Pattern: "key": number in removed but not in added (or lower in added)
    const removedMatch = removed.match(new RegExp(`"${key}"\\s*:\\s*(\\d+)`));
    const addedMatch = added.match(new RegExp(`"${key}"\\s*:\\s*(\\d+)`));
    if (removedMatch && !addedMatch) {
      violations.push(`Jest coverage threshold "${key}" removed in package.json (independent review needed)`);
    } else if (removedMatch && addedMatch) {
      const oldVal = parseInt(removedMatch[1], 10);
      const newVal = parseInt(addedMatch[1], 10);
      if (newVal < oldVal) {
        violations.push(`Jest coverage threshold "${key}" lowered from ${oldVal} to ${newVal} in package.json (independent review needed)`);
      }
    }
  }
  return violations;
}

function checkTestFileDeletion(changes, addedLines, removedLines, lockedPaths) {
  const violations = [];
  for (const { status, path } of changes) {
    if (status === "D" && (TEST_FILE.test(path) || under(path, lockedPaths))) {
      // Check if the deleted file had meaningful assertions (from removed lines)
      const removed = (removedLines[path] || []).join("\n");
      let hadAssertion = false;
      for (const pattern of MEANINGFUL_ASSERTION_PATTERNS) {
        if (pattern.test(removed)) {
          hadAssertion = true;
          break;
        }
      }
      if (hadAssertion) {
        violations.push(`Assertion-bearing test file deleted: ${path} (independent review needed)`);
      } else {
        violations.push(`Test file deleted: ${path} (independent review needed)`);
      }
    }
  }
  return violations;
}

export function checkContractLock({ changes, addedLines = {}, removedLines = {}, labels = [], lockedPaths = DEFAULT_LOCKED_PATHS, commits = [], lockedDrift = [], docsFolder = DEFAULT_PRODUCT_DOCS_FOLDER }) {
  docsFolder = normalizeProductDocsFolder(docsFolder);
  const isDeliveryPR = labels.includes("ai:delivery");
  const isContractPR = labels.includes("ai:contract") && !isDeliveryPR;
  const violations = [];

  if (isDeliveryPR) {
    const contract = commits.find((c) => isContractCommit(c.files, lockedPaths, docsFolder));
    if (!contract) violations.push(`Delivery PR has no contract commit (only ${docsFolder}/ + locked tests) in its history`);
    for (const c of commits) {
      if (isContractCommit(c.files, lockedPaths, docsFolder)) continue;
      for (const f of c.files) if (under(f, lockedPaths)) violations.push(`Build commit ${c.sha.slice(0, 7)} changed locked test: ${f}`);
    }
    // Check lockedDrift for modifications, deletions, and renames away from locked paths
    for (const f of lockedDrift) violations.push(`Locked test differs from the approved contract commit: ${f}`);
    // Also check for locked tests that were deleted or renamed away (not present in lockedDrift because they don't exist at HEAD)
    // This is handled by the commit file check above (build commit check catches renames/deletions in build commits)
  }

  for (const { status, path } of changes) {
    if (isDeliveryPR) continue;
    if (!isContractPR && under(path, lockedPaths)) {
      violations.push(`Locked acceptance test ${status === "D" ? "deleted" : "changed"} in a non-contract PR: ${path}`);
    }
    if (isContractPR && !under(path, lockedPaths) && !under(path, contractDocPaths(docsFolder))) {
      violations.push(`Contract PR may only contain the contract (${docsFolder}/) and its tests: ${path}`);
    }
  }

  // Skip/focus detection (existing)
  for (const [path, lines] of Object.entries(addedLines)) {
    if (!TEST_FILE.test(path) && !under(path, lockedPaths)) continue;
    for (const line of lines) {
      if (SKIP_PATTERNS.some((re) => re.test(line))) {
        violations.push(`Test skipped or focused in ${path}: ${line.trim()}`);
      }
    }
  }

  // New: Assertion integrity checks
  for (const path of new Set([...Object.keys(addedLines), ...Object.keys(removedLines)])) {
    violations.push(...checkAssertionIntegrity(addedLines, removedLines, path, lockedPaths));
    violations.push(...checkPackageJsonThresholds(addedLines, removedLines, path));
  }

  // New: Test file deletion check
  violations.push(...checkTestFileDeletion(changes, addedLines, removedLines, lockedPaths));

  return { ok: violations.length === 0, isContractPR, isDeliveryPR, violations };
}

export function parseNameStatus(text) {
  const changes = [];
  for (const raw of text.split("\n")) {
    if (!raw.trim()) continue;
    const [status, ...paths] = raw.split("\t");
    for (const path of paths) changes.push({ status: status[0], path });
  }
  return changes;
}

export function parseAddedLines(diffText) {
  const added = {};
  let current = null;
  for (const line of diffText.split("\n")) {
    if (line.startsWith("+++ ")) {
      current = line === "+++ /dev/null" ? null : line.slice(6);
      if (current) added[current] ??= [];
    } else if (current && line.startsWith("+")) {
      added[current].push(line.slice(1));
    }
  }
  return added;
}

export function parseRemovedLines(diffText) {
  const removed = {};
  let current = null;
  for (const line of diffText.split("\n")) {
    if (line.startsWith("--- ")) {
      current = line === "--- /dev/null" ? null : line.slice(6);
      if (current) removed[current] ??= [];
    } else if (current && line.startsWith("-")) {
      removed[current].push(line.slice(1));
    }
  }
  return removed;
}

function main() {
  const base = process.env.BASE_REF || "origin/main";
  const head = process.env.CONTRACT_LOCK_HEAD || "HEAD";
  const labels = (process.env.PR_LABELS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const lockedPaths = (process.env.CONTRACT_LOCK_PATHS || DEFAULT_LOCKED_PATHS.join(","))
    .split(",").map((s) => s.trim()).filter(Boolean)
    .map((p) => (p.endsWith("/") ? p : p + "/"));
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const manifestPath = ".ai-org/manifest.json";
  const manifest = git("ls-tree", "--name-only", base, "--", manifestPath).trim()
    ? JSON.parse(git("show", `${base}:${manifestPath}`)) : {};
  const docsFolder = resolveProductDocsFolder(manifest);
  const range = `${base}...${head}`;
  const changes = parseNameStatus(git("diff", "--name-status", "--find-renames", range));
  const diffText = git("diff", "-U0", "--no-color", range);
  const addedLines = parseAddedLines(diffText);
  const removedLines = parseRemovedLines(diffText);
  let commits = [], lockedDrift = [];
  if (labels.includes("ai:delivery")) {
    const shas = git("log", "--no-merges", "--format=%H", range.replace("...", "..")).split("\n").filter(Boolean);
    commits = shas.map((sha) => ({ sha, files: git("diff-tree", "--no-commit-id", "--name-only", "-r", sha).split("\n").filter(Boolean) }));
    const contract = commits.find((c) => isContractCommit(c.files, lockedPaths, docsFolder));
    if (contract) {
      // Include deleted/renamed locked files in drift check
      lockedDrift = git("diff", "--name-only", "--diff-filter=D,R", contract.sha, head, "--", ...lockedPaths).split("\n").filter(Boolean);
      // Also include modified locked files
      const modified = git("diff", "--name-only", "--diff-filter=M", contract.sha, head, "--", ...lockedPaths).split("\n").filter(Boolean);
      lockedDrift.push(...modified);
    }
  }
  const result = checkContractLock({ changes, addedLines, removedLines, labels, lockedPaths, commits, lockedDrift, docsFolder });

  const kind = result.isDeliveryPR ? "delivery PR" : result.isContractPR ? "contract PR" : "build/fix PR";
  const header = `contract-lock: ${result.ok ? "PASS" : "FAIL"} (${kind}; ` +
    `base ${base}; locked: ${lockedPaths.join(", ")}; ${changes.length} changed files)`;
  const body = result.violations.map((v) => `- ${v}`).join("\n");
  console.log(header + (body ? "\n" + body : ""));
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${header}\n${body || "No violations."}\n` +
      (result.ok ? "" : "\nFix: never edit locked tests in a build PR. See AGENTS.md §7A rule 4.\n"));
  }
  process.exit(result.ok ? 0 : 1);
}

if (isMain(import.meta.url)) main();