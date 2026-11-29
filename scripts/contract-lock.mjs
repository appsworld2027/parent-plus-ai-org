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

// Patterns that indicate a false/tautological assertion (added lines) - exclude comments
const FALSE_ASSERTION_PATTERNS = [
  /\bassert\.ok\(\s*true\s*\)/,
  /\bassert\.strictEqual\(\s*([^,]+)\s*,\s*\1\s*\)/,
  /\bassert\.deepStrictEqual\(\s*([^,]+)\s*,\s*\1\s*\)/,
  /\bexpect\(\s*true\s*\)\s*\.\s*toBe\(\s*true\s*\)/,
  /\bexpect\(\s*([^)]+)\s*\)\s*\.\s*toBe\(\s*\1\s*\)/,
  /\bexpect\(\s*([^)]+)\s*\)\s*\.\s*toEqual\(\s*\1\s*\)/,
  /\bassert\.equal\(\s*([^,]+)\s*,\s*\1\s*\)/,
  /\bassert\(true\)/,
];

// Patterns that indicate a meaningful assertion (removed lines - heuristic) - exclude comments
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

function stripComments(text) {
  // Remove single-line comments and inline comments, preserve string literals
  return text
    .replace(/\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
}

function normalizeAssertionChain(text) {
  // Normalize whitespace and extract complete expect/assert chains
  return text
    .replace(/\s+/g, ' ')
    .replace(/\.\s+/g, '.')
    .replace(/\s*\(\s*/g, '(')
    .replace(/\s*\)\s*/g, ')')
    .replace(/\s*,\s*/g, ',')
    .trim();
}

function extractAssertionChains(source) {
  // Extract complete assertion chains from test source (expect(...).toBe(...), assert.equal(...), etc.)
  // Handles multiline chains by normalizing whitespace first
  const normalized = normalizeAssertionChain(source);
  const chains = [];
  
  // Match expect(...).matcher(...) chains (including chained matchers like .toBe().toEqual())
  const expectRegex = /expect\([^)]+\)(?:(?:\.\w+\([^)]*\))+)/g;
  let match;
  while ((match = expectRegex.exec(normalized)) !== null) {
    chains.push(match[0]);
  }
  
  // Match assert.method(...) calls
  const assertRegex = /\bassert\.\w+\([^)]+\)/g;
  while ((match = assertRegex.exec(normalized)) !== null) {
    chains.push(match[0]);
  }
  
  return chains;
}

function checkAssertionIntegrity(addedLines, removedLines, path, lockedPaths, baseRef, headRef, git) {
  const violations = [];
  const isTestFile = TEST_FILE.test(path) || under(path, lockedPaths);
  if (!isTestFile) return violations;

  // For test files, get full source at base and head for accurate comparison
  let baseSource = "", headSource = "";
  try {
    baseSource = git("show", `${baseRef}:${path}`).trim();
  } catch { /* file may not exist at base */ }
  try {
    headSource = git("show", `${headRef}:${path}`).trim();
  } catch { /* file may not exist at head */ }

  const baseStripped = stripComments(baseSource);
  const headStripped = stripComments(headSource);

  // 1. Detect false/tautological assertions in added lines (non-comment code only)
  const addedRaw = (addedLines[path] || []).join("\n");
  const added = stripComments(addedRaw);
  for (const pattern of FALSE_ASSERTION_PATTERNS) {
    if (pattern.test(added)) {
      violations.push(`False/tautological assertion added in ${path} (independent review needed)`);
      break;
    }
  }

  // 2. For multiline matcher weakening: compare full assertion chains between base and head
  if (baseSource || headSource) {
    const baseChains = extractAssertionChains(baseStripped);
    const headChains = extractAssertionChains(headStripped);
    
    // Count occurrences of each chain type
    const baseCounts = new Map();
    const headCounts = new Map();
    
    for (const chain of baseChains) {
      baseCounts.set(chain, (baseCounts.get(chain) || 0) + 1);
    }
    for (const chain of headChains) {
      headCounts.set(chain, (headCounts.get(chain) || 0) + 1);
    }
    
    // Check for disappeared assertions (present in base, absent or reduced in head)
    for (const [chain, baseCount] of baseCounts) {
      const headCount = headCounts.get(chain) || 0;
      if (headCount < baseCount) {
        // Check if this looks like weakening (strong matcher replaced by weak)
        const isStrong = WEAKENING_PATTERNS.removed.some(rp => rp.test(chain));
        const hasWeakReplacement = WEAKENING_PATTERNS.added.some(ap => 
          headChains.some(hc => ap.test(hc))
        );
        
        if (isStrong && hasWeakReplacement) {
          violations.push(`Assertion weakened in ${path} (independent review needed)`);
        } else if (headCount === 0) {
          violations.push(`Meaningful assertion removed in ${path} (independent review needed)`);
        } else {
          violations.push(`Assertion count reduced in ${path} (independent review needed)`);
        }
        break; // One violation per file is enough
      }
    }
    
    // Also check for weakening via line-based patterns as fallback
    const removedRaw = (removedLines[path] || []).join("\n");
    const removed = stripComments(removedRaw);
    let hadMeaningfulAssertion = false;
    for (const pattern of MEANINGFUL_ASSERTION_PATTERNS) {
      if (pattern.test(removed)) {
        hadMeaningfulAssertion = true;
        break;
      }
    }
    if (hadMeaningfulAssertion && !violations.some(v => v.includes(path))) {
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
  }

  return violations;
}

function parseJestThresholds(packageJsonText) {
  try {
    const pkg = JSON.parse(packageJsonText);
    const thresholds = pkg?.jest?.coverageThreshold?.global;
    if (!thresholds || typeof thresholds !== 'object') return null;
    const result = {};
    for (const key of ['branches', 'lines', 'functions', 'statements']) {
      const val = thresholds[key];
      if (typeof val === 'number') result[key] = val;
    }
    return Object.keys(result).length > 0 ? result : null;
  } catch {
    return null;
  }
}

function checkPackageJsonThresholds(addedLines, removedLines, path, baseRef, headRef, git) {
  const violations = [];
  if (path !== "package.json") return violations;

  // Get actual package.json at base and head
  let basePkg = "", headPkg = "";
  try {
    basePkg = git("show", `${baseRef}:package.json`).trim();
  } catch { /* file may not exist at base */ }
  try {
    headPkg = git("show", `${headRef}:package.json`).trim();
  } catch { /* file may not exist at head */ }

  const baseThresholds = parseJestThresholds(basePkg);
  const headThresholds = parseJestThresholds(headPkg);

  if (!baseThresholds && !headThresholds) return violations;

  const allKeys = new Set([...Object.keys(baseThresholds || {}), ...Object.keys(headThresholds || {})]);
  for (const key of allKeys) {
    const baseVal = baseThresholds?.[key];
    const headVal = headThresholds?.[key];

    if (baseVal !== undefined && headVal === undefined) {
      violations.push(`Jest coverage threshold "${key}" removed in package.json (independent review needed)`);
    } else if (baseVal !== undefined && headVal !== undefined) {
      // Negative threshold = maximum uncovered, more negative = weaker (less strict)
      // Positive threshold = minimum covered, more positive = stronger
      const baseAbs = Math.abs(baseVal);
      const headAbs = Math.abs(headVal);
      const baseSign = Math.sign(baseVal);
      const headSign = Math.sign(headVal);

      if (baseSign !== headSign) {
        // Sign change - conservative: flag for review
        violations.push(`Jest coverage threshold "${key}" sign changed from ${baseVal} to ${headVal} in package.json (independent review needed)`);
      } else if (baseSign > 0) {
        // Positive: minimum coverage, lower is weaker
        if (headVal < baseVal) {
          violations.push(`Jest coverage threshold "${key}" lowered from ${baseVal} to ${headVal} in package.json (independent review needed)`);
        }
      } else if (baseSign < 0) {
        // Negative: maximum uncovered, more negative (larger absolute) is weaker
        if (headAbs > baseAbs) {
          violations.push(`Jest coverage threshold "${key}" relaxed from ${baseVal} to ${headVal} in package.json (independent review needed)`);
        }
      }
      // Zero threshold - treat as positive (minimum 0% coverage)
    }
  }
  return violations;
}

function checkTestFileDeletion(changes, addedLines, removedLines, lockedPaths) {
  const violations = [];
  for (const { status, path } of changes) {
    if (status === "D" && (TEST_FILE.test(path) || under(path, lockedPaths))) {
      // Check if the deleted file had meaningful assertions (from removed lines)
      const removedRaw = (removedLines[path] || []).join("\n");
      const removed = stripComments(removedRaw);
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

export function checkContractLock({ changes, addedLines = {}, removedLines = {}, labels = [], lockedPaths = DEFAULT_LOCKED_PATHS, commits = [], lockedDrift = [], docsFolder = DEFAULT_PRODUCT_DOCS_FOLDER, baseRef, headRef, git }) {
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

  // Assertion integrity checks
  for (const path of new Set([...Object.keys(addedLines), ...Object.keys(removedLines)])) {
    violations.push(...checkAssertionIntegrity(addedLines, removedLines, path, lockedPaths, baseRef, headRef, git));
    if (baseRef && headRef && git) {
      violations.push(...checkPackageJsonThresholds(addedLines, removedLines, path, baseRef, headRef, git));
    }
  }

  // Test file deletion check
  violations.push(...checkTestFileDeletion(changes, addedLines, removedLines, lockedPaths));

  return { ok: violations.length === 0, isContractPR, isDeliveryPR, violations };
}

export function parseNameStatus(text) {
  const changes = [];
  // Parse NUL-separated output from git diff --name-status -z --no-renames
  // Format: status\0path\0 (for renames: status\0oldpath\0newpath\0)
  const parts = text.split('\0').filter(Boolean);
  for (let i = 0; i < parts.length; ) {
    const status = parts[i++];
    if (i >= parts.length) break;
    const path = parts[i++];
    changes.push({ status: status[0], path });
    // With --no-renames, renames appear as D (delete) + A (add), not R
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

function getChangedTestPaths(changes, lockedPaths) {
  const testPaths = new Set();
  for (const { status, path } of changes) {
    if (TEST_FILE.test(path) || under(path, lockedPaths)) {
      testPaths.add(path);
    }
  }
  return testPaths;
}

function buildDiffMapsForPaths(paths, baseRef, headRef, git) {
  const addedLines = {};
  const removedLines = {};
  
  for (const path of paths) {
    try {
      // Use per-path diff with -U0 (no context) and --no-renames
      const diffText = git("diff", "--no-renames", "-U0", `${baseRef}...${headRef}`, "--", path);
      const added = parseAddedLines(diffText);
      const removed = parseRemovedLines(diffText);
      Object.assign(addedLines, added);
      Object.assign(removedLines, removed);
    } catch (e) {
      // File may not exist at one side; try to get content from the side that exists
      try {
        const headContent = git("show", `${headRef}:${path}`).trim();
        if (headContent) {
          addedLines[path] = headContent.split('\n');
        }
      } catch {}
      try {
        const baseContent = git("show", `${baseRef}:${path}`).trim();
        if (baseContent) {
          removedLines[path] = baseContent.split('\n');
        }
      } catch {}
    }
  }
  
  return { addedLines, removedLines };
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
  
  // Get merge base for accurate diffs
  const mergeBase = git("merge-base", base, head).trim();
  
  // Use -z --no-renames for reliable path parsing (renames become D+A)
  const nameStatusText = git("diff", "--name-status", "-z", "--no-renames", `${mergeBase}...${head}`);
  const changes = parseNameStatus(nameStatusText);
  
  // Build diff maps only for test/locked paths using per-path diffs
  const testPaths = getChangedTestPaths(changes, lockedPaths);
  const { addedLines, removedLines } = buildDiffMapsForPaths(testPaths, mergeBase, head, git);
  
  let commits = [], lockedDrift = [];
  if (labels.includes("ai:delivery")) {
    const shas = git("log", "--no-merges", "--format=%H", `${mergeBase}..${head}`).split("\n").filter(Boolean);
    commits = shas.map((sha) => ({ sha, files: git("diff-tree", "--no-commit-id", "--name-only", "-r", sha).split("\n").filter(Boolean) }));
    const contract = commits.find((c) => isContractCommit(c.files, lockedPaths, docsFolder));
    if (contract) {
      // Use unrestricted diff (no --diff-filter) to catch all changes including additions, deletions, renames
      // Split into separate calls to avoid "unknown change class comma" error
      const deleted = git("diff", "--name-only", "--diff-filter=D", contract.sha, head, "--", ...lockedPaths).split("\n").filter(Boolean);
      const renamed = git("diff", "--name-only", "--diff-filter=R", contract.sha, head, "--", ...lockedPaths).split("\n").filter(Boolean);
      const modified = git("diff", "--name-only", "--diff-filter=M", contract.sha, head, "--", ...lockedPaths).split("\n").filter(Boolean);
      const added = git("diff", "--name-only", "--diff-filter=A", contract.sha, head, "--", ...lockedPaths).split("\n").filter(Boolean);
      lockedDrift.push(...deleted, ...renamed, ...modified, ...added);
    }
  }
  
  const result = checkContractLock({ 
    changes, 
    addedLines, 
    removedLines, 
    labels, 
    lockedPaths, 
    commits, 
    lockedDrift, 
    docsFolder, 
    baseRef: mergeBase, 
    headRef: head, 
    git 
  });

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