// Controlled tool broker for bounded autonomous execution (P0-A4).
// Grants file, repo-exploration, test-execution, browser, API, database,
// artifact capture, and controller-mediated PR capabilities strictly via policy.
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  constants,
  openSync,
  closeSync,
  fstatSync,
  lstatSync,
  realpathSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  mkdirSync,
  existsSync,
} from "node:fs";
import { resolve, relative, dirname, join, sep, isAbsolute } from "node:path";
import { isIP } from "node:net";

const execFileAsync = promisify(execFile);

const SKIP_DIRS = new Set([".git", "node_modules", ".next", "dist", "build", ".expo", "coverage", ".turbo"]);
const SCRUB_ENV_PATTERN = /(?:KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH|COOKIE|BEARER|SESSION)/i;
const DEFAULT_MAX_CALLS = 80;
const DEFAULT_MAX_FILE_BYTES = 512 * 1024;
const DEFAULT_TIMEOUT_MS = 120000;
const MAX_OUTPUT_CHARS = 32000;

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function canonicalJson(value) {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : "null";
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (typeof value === "object") {
    return "{" + Object.keys(value).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
  }
  return "null";
}

function globToRegex(pattern) {
  const normalized = String(pattern || "").replace(/^\/+/, "");
  let re = "^";
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === "*") {
      if (normalized[i + 1] === "*") {
        if (normalized[i + 2] === "/") {
          re += "(?:.*/)?";
          i += 2;
        } else {
          re += ".*";
          i += 1;
        }
      } else {
        re += "[^/]*";
      }
    } else if (ch === "?") {
      re += "[^/]";
    } else if ("\\.^$+{}()|[]".includes(ch)) {
      re += "\\" + ch;
    } else {
      re += ch;
    }
  }
  re += "$";
  return new RegExp(re);
}

function matchesAny(relPath, patterns = []) {
  const clean = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  return patterns.some((p) => {
    const norm = String(p).replace(/\\/g, "/").replace(/^\/+/, "");
    return clean === norm || globToRegex(norm).test(clean);
  });
}

function scrubEnvironment(extraEnv = {}) {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined) continue;
    if (SCRUB_ENV_PATTERN.test(k)) continue;
    env[k] = v;
  }
  for (const [k, v] of Object.entries(extraEnv || {})) {
    if (v !== undefined && !SCRUB_ENV_PATTERN.test(k)) env[k] = String(v);
  }
  env.CI = "1";
  env.TZ = "UTC";
  env.LANG = "C.UTF-8";
  env.GH_PROMPT_DISABLED = "1";
  env.GIT_TERMINAL_PROMPT = "0";
  return env;
}

function assertValidRelPath(relPath) {
  if (typeof relPath !== "string" || !relPath.trim() || relPath.length > 300) {
    throw new Error("Invalid relative path");
  }
  if (isAbsolute(relPath) || relPath.includes("\0") || relPath.includes("\\")) {
    throw new Error("Path must be a clean relative path");
  }
  const parts = relPath.split("/");
  if (parts.some((p) => !p || p === "." || p === "..")) {
    throw new Error("Path traversal segment denied");
  }
  if (parts[0] === ".git") {
    throw new Error(".git access is denied");
  }
  return parts.join("/");
}

function resolveWorkspaceTarget(rootReal, relPath, { mustExist = true } = {}) {
  const clean = assertValidRelPath(relPath);
  const abs = resolve(rootReal, clean);
  if (abs !== rootReal && !abs.startsWith(rootReal + sep)) {
    throw new Error("Path escapes workspace root");
  }
  let probe = abs;
  while (!existsSync(probe)) {
    const parent = dirname(probe);
    if (parent === probe) break;
    probe = parent;
  }
  const probeReal = realpathSync(probe);
  if (probeReal !== rootReal && !probeReal.startsWith(rootReal + sep)) {
    throw new Error("Symlink escapes workspace root");
  }
  if (mustExist) {
    const st = lstatSync(abs);
    if (st.isSymbolicLink()) throw new Error("Symlink target denied");
    if (realpathSync(abs) !== abs) throw new Error("Noncanonical target denied");
  }
  return { clean, abs };
}

function readRegularUtf8(absPath, maxBytes) {
  const fd = openSync(absPath, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const st = fstatSync(fd);
    if (!st.isFile() || st.nlink !== 1) throw new Error("Nonregular or hardlinked file denied");
    if (st.size > maxBytes) throw new Error("File exceeds bounded read size");
    const buf = readFileSync(fd);
    const text = buf.toString("utf8");
    if (!Buffer.from(text, "utf8").equals(buf)) throw new Error("Non-UTF-8 binary file");
    return text;
  } finally {
    closeSync(fd);
  }
}

function capText(value, limit = MAX_OUTPUT_CHARS) {
  const text = String(value ?? "");
  return text.length > limit ? text.slice(0, limit) + `\n... (${text.length - limit} chars truncated)` : text;
}

function isBlockedPrivateIp(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (isIP(host) === 4) {
    const [a, b] = host.split(".").map(Number);
    if (a === 169 && b === 254) return true;
    if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return true;
    if (a === 0) return true;
  }
  if (isIP(host) === 6 && (host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd"))) {
    return true;
  }
  return false;
}

export function policyForStage({
  stage,
  role,
  workspaceRoot,
  artifactRoot = "",
  readGlobs = ["**/*"],
  writeGlobs = [],
  lockedPaths = ["tests/acceptance/**", ".github/workflows/**", "governance/AUTONOMY_POLICY.json"],
  allowedCommands = [],
  allowBrowser = false,
  allowedOrigins = [],
  allowApi = false,
  allowedApiBaseUrls = [],
  allowDatabase = false,
  allowedDbMode = "readonly",
  allowPr = false,
  requireTestsPassedBeforePr = true,
  maxCalls = DEFAULT_MAX_CALLS,
} = {}) {
  const readOnlyStages = new Set(["ai:review", "ai:qa", "ai:tests-review", "ai:tests-signoff"]);
  const docStages = new Set(["ai:discovery", "ai:plan", "ai:lane-a", "ai:lane-b", "ai:design"]);
  const testAuthorStage = stage === "ai:tests";
  const isReadOnly = readOnlyStages.has(stage) || role === "rex-reviewer";

  let effectiveWriteGlobs = [...writeGlobs];
  let effectiveLocked = [...lockedPaths];
  if (isReadOnly) {
    effectiveWriteGlobs = [];
  } else if (testAuthorStage) {
    if (!effectiveWriteGlobs.length) effectiveWriteGlobs = ["tests/**", "docs/product/**"];
    effectiveLocked = effectiveLocked.filter((p) => !p.startsWith("tests/acceptance"));
  } else if (docStages.has(stage)) {
    if (!effectiveWriteGlobs.length) effectiveWriteGlobs = ["docs/**", "architecture/**", "product/**"];
  } else {
    if (!effectiveWriteGlobs.length) effectiveWriteGlobs = ["src/**", "server/**", "public/**", "app/**", "scripts/**", "tests/**", "docs/**", "supabase/**"];
  }

  return Object.freeze({
    workspaceRoot,
    artifactRoot,
    allowExploration: true,
    allowWrite: !isReadOnly && effectiveWriteGlobs.length > 0,
    readGlobs,
    writeGlobs: effectiveWriteGlobs,
    lockedPaths: effectiveLocked,
    allowCommand: allowedCommands.length > 0,
    allowedCommands,
    allowBrowser: Boolean(allowBrowser && allowedOrigins.length > 0),
    allowedOrigins,
    allowApi: Boolean(allowApi && allowedApiBaseUrls.length > 0),
    allowedApiBaseUrls,
    allowDatabase: Boolean(allowDatabase),
    allowedDbMode,
    allowPr: Boolean(!isReadOnly && allowPr),
    requireTestsPassedBeforePr,
    maxCalls,
  });
}

export const TOOL_CATALOG = Object.freeze({
  list_files: {
    description: "List workspace files within authorized read scope.",
    parameters: {
      type: "object",
      properties: { path: { type: "string" }, depth: { type: "integer", minimum: 1, maximum: 5 } },
      required: [],
      additionalProperties: false,
    },
  },
  read_file: {
    description: "Read a UTF-8 file in the workspace with optional line range.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string" },
        startLine: { type: "integer", minimum: 1 },
        endLine: { type: "integer", minimum: 1 },
      },
      required: ["path"],
      additionalProperties: false,
    },
  },
  search_text: {
    description: "Search authorized workspace files for text or regex pattern.",
    parameters: {
      type: "object",
      properties: {
        pattern: { type: "string" },
        path: { type: "string" },
        maxMatches: { type: "integer", minimum: 1, maximum: 100 },
      },
      required: ["pattern"],
      additionalProperties: false,
    },
  },
  write_file: {
    description: "Create or overwrite a file inside the writable allowlist (excluding locked paths).",
    parameters: {
      type: "object",
      properties: { path: { type: "string" }, content: { type: "string" } },
      required: ["path", "content"],
      additionalProperties: false,
    },
  },
  edit_file: {
    description: "Replace one unique substring in an already-read writable file using its expectedSha256.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string" },
        oldText: { type: "string" },
        newText: { type: "string" },
        expectedSha256: { type: "string" },
      },
      required: ["path", "oldText", "newText", "expectedSha256"],
      additionalProperties: false,
    },
  },
  run_command: {
    description: "Execute an allowlisted test/build/inspection command without shell interpolation.",
    parameters: {
      type: "object",
      properties: {
        executable: { type: "string" },
        args: { type: "array", items: { type: "string" } },
      },
      required: ["executable", "args"],
      additionalProperties: false,
    },
  },
  browser_check: {
    description: "Inspect a browser-rendered URL within allowedOrigins and capture DOM/console/accessibility evidence.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string" },
        actions: { type: "array", items: { type: "object" } },
      },
      required: ["url"],
      additionalProperties: false,
    },
  },
  api_request: {
    description: "Call an authorized API endpoint within allowedApiBaseUrls.",
    parameters: {
      type: "object",
      properties: {
        method: { type: "string", enum: ["GET", "POST", "PUT", "PATCH", "DELETE"] },
        url: { type: "string" },
        headers: { type: "object" },
        body: { type: "string" },
      },
      required: ["method", "url"],
      additionalProperties: false,
    },
  },
  db_query: {
    description: "Run a scoped SQL query within allowedDbMode via the controller DB runner.",
    parameters: {
      type: "object",
      properties: {
        sql: { type: "string" },
        params: { type: "array" },
        tenantId: { type: "string" },
      },
      required: ["sql"],
      additionalProperties: false,
    },
  },
  capture_artifact: {
    description: "Persist a named evidence or deliverable artifact in the artifact directory.",
    parameters: {
      type: "object",
      properties: { name: { type: "string" }, content: { type: "string" } },
      required: ["name", "content"],
      additionalProperties: false,
    },
  },
  create_or_update_pr: {
    description: "Create or update a scoped PR through the controller after verification checks pass.",
    parameters: {
      type: "object",
      properties: {
        branch: { type: "string" },
        base: { type: "string" },
        title: { type: "string" },
        body: { type: "string" },
        files: { type: "array", items: { type: "string" } },
      },
      required: ["branch", "base", "title", "body", "files"],
      additionalProperties: false,
    },
  },
});

export function createToolBroker(policyInput = {}, capabilities = {}) {
  if (!policyInput || typeof policyInput.workspaceRoot !== "string" || !existsSync(policyInput.workspaceRoot)) {
    throw new Error("Tool broker requires an existing workspaceRoot");
  }
  const rootReal = realpathSync(policyInput.workspaceRoot);
  if (!lstatSync(rootReal).isDirectory()) throw new Error("workspaceRoot must be a directory");

  const artifactReal = policyInput.artifactRoot
    ? (() => {
        mkdirSync(policyInput.artifactRoot, { recursive: true });
        return realpathSync(policyInput.artifactRoot);
      })()
    : "";

  const policy = {
    allowExploration: policyInput.allowExploration !== false,
    allowWrite: policyInput.allowWrite === true,
    readGlobs: Array.isArray(policyInput.readGlobs) ? policyInput.readGlobs : ["**/*"],
    writeGlobs: Array.isArray(policyInput.writeGlobs) ? policyInput.writeGlobs : [],
    lockedPaths: Array.isArray(policyInput.lockedPaths) ? policyInput.lockedPaths : [],
    allowCommand: policyInput.allowCommand === true,
    allowedCommands: Array.isArray(policyInput.allowedCommands) ? policyInput.allowedCommands : [],
    allowBrowser: policyInput.allowBrowser === true,
    allowedOrigins: Array.isArray(policyInput.allowedOrigins) ? policyInput.allowedOrigins : [],
    allowApi: policyInput.allowApi === true,
    allowedApiBaseUrls: Array.isArray(policyInput.allowedApiBaseUrls) ? policyInput.allowedApiBaseUrls : [],
    allowDatabase: policyInput.allowDatabase === true,
    allowedDbMode: policyInput.allowedDbMode || "readonly",
    allowPr: policyInput.allowPr === true,
    requireTestsPassedBeforePr: policyInput.requireTestsPassedBeforePr !== false,
    maxCalls: Number.isSafeInteger(policyInput.maxCalls) && policyInput.maxCalls > 0 ? policyInput.maxCalls : DEFAULT_MAX_CALLS,
    maxFileBytes: Number.isSafeInteger(policyInput.maxFileBytes) && policyInput.maxFileBytes > 0 ? policyInput.maxFileBytes : DEFAULT_MAX_FILE_BYTES,
    timeoutMs: Number.isSafeInteger(policyInput.timeoutMs) && policyInput.timeoutMs > 0 ? policyInput.timeoutMs : DEFAULT_TIMEOUT_MS,
  };

  const reads = new Map();
  const writes = new Map();
  const artifacts = new Map();
  const entries = [];
  let testsPassed = false;
  let callCount = 0;

  const canRead = (rel) => matchesAny(rel, policy.readGlobs);
  const canWrite = (rel) =>
    policy.allowWrite &&
    matchesAny(rel, policy.writeGlobs) &&
    !matchesAny(rel, policy.lockedPaths);

  function enabledToolNames() {
    const names = [];
    if (policy.allowExploration) names.push("list_files", "read_file", "search_text");
    if (policy.allowWrite) names.push("write_file", "edit_file");
    if (policy.allowCommand) names.push("run_command");
    if (policy.allowBrowser) names.push("browser_check");
    if (policy.allowApi) names.push("api_request");
    if (policy.allowDatabase) names.push("db_query");
    if (artifactReal) names.push("capture_artifact");
    if (policy.allowPr) names.push("create_or_update_pr");
    return names;
  }

  function recordAudit(seq, tool, args, ok, durationMs, resultOrError) {
    const sanitizedArgs = tool === "api_request" && args?.headers
      ? { ...args, headers: "[REDACTED]" }
      : args;
    entries.push({
      seq,
      tool,
      argsDigest: sha256(canonicalJson(sanitizedArgs ?? {})),
      ok,
      durationMs,
      resultDigest: sha256(canonicalJson(resultOrError)),
      ...(ok && resultOrError?.afterSha256 ? { artifactSha256: resultOrError.afterSha256 } : {}),
      ...(ok && resultOrError?.sha256 ? { artifactSha256: resultOrError.sha256 } : {}),
    });
  }

  function recordArtifact(name, content) {
    if (!artifactReal) return null;
    const safeName = String(name).replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
    if (!safeName || safeName === "." || safeName === "..") throw new Error("Invalid artifact name");
    const target = resolve(artifactReal, safeName);
    if (!target.startsWith(artifactReal + sep)) throw new Error("Artifact path escapes artifactRoot");
    writeFileSync(target, content, { mode: 0o600 });
    const digest = sha256(content);
    artifacts.set(safeName, { path: target, sha256: digest, bytes: Buffer.byteLength(content) });
    return { name: safeName, path: target, sha256: digest };
  }

  async function runInternal(name, args = {}) {
    if (!enabledToolNames().includes(name)) {
      throw new Error(`Tool ${name} is not enabled by controller policy`);
    }
    switch (name) {
      case "list_files": {
        const sub = args.path && args.path !== "." ? resolveWorkspaceTarget(rootReal, args.path, { mustExist: true }) : { clean: ".", abs: rootReal };
        const depth = Math.max(1, Math.min(5, Number.isInteger(args.depth) ? args.depth : 3));
        const files = [];
        const walk = (dirAbs, relPrefix, lvl) => {
          const items = readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
          for (const item of items) {
            if (SKIP_DIRS.has(item.name) || item.isSymbolicLink()) continue;
            const rel = relPrefix ? `${relPrefix}/${item.name}` : item.name;
            if (item.isDirectory()) {
              files.push(`${rel}/`);
              if (lvl + 1 < depth && files.length < 800) walk(join(dirAbs, item.name), rel, lvl + 1);
            } else if (canRead(rel)) {
              files.push(rel);
            }
            if (files.length >= 800) return;
          }
        };
        walk(sub.abs, sub.clean === "." ? "" : sub.clean, 0);
        return { files };
      }
      case "read_file": {
        const { clean, abs } = resolveWorkspaceTarget(rootReal, args.path, { mustExist: true });
        if (!canRead(clean)) throw new Error(`Read denied by policy for ${clean}`);
        const content = readRegularUtf8(abs, policy.maxFileBytes);
        const digest = sha256(content);
        reads.set(clean, digest);
        const lines = content.split("\n");
        const start = Math.max(1, Number.isInteger(args.startLine) ? args.startLine : 1);
        const end = Math.min(lines.length, Number.isInteger(args.endLine) ? args.endLine : start + 399);
        const slice = lines.slice(start - 1, end).join("\n");
        return {
          path: clean,
          sha256: digest,
          startLine: start,
          endLine: end,
          totalLines: lines.length,
          content: capText(slice, policy.maxFileBytes),
        };
      }
      case "search_text": {
        if (typeof args.pattern !== "string" || !args.pattern || args.pattern.length > 300) {
          throw new Error("Invalid search pattern");
        }
        const sub = args.path && args.path !== "." ? resolveWorkspaceTarget(rootReal, args.path, { mustExist: true }) : { clean: ".", abs: rootReal };
        const maxMatches = Math.max(1, Math.min(100, Number.isInteger(args.maxMatches) ? args.maxMatches : 30));
        let regex;
        try { regex = new RegExp(args.pattern); } catch { regex = null; }
        const matches = [];
        const walk = (dirAbs, relPrefix) => {
          if (matches.length >= maxMatches) return;
          for (const item of readdirSync(dirAbs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
            if (matches.length >= maxMatches) return;
            if (SKIP_DIRS.has(item.name) || item.isSymbolicLink()) continue;
            const rel = relPrefix ? `${relPrefix}/${item.name}` : item.name;
            const full = join(dirAbs, item.name);
            if (item.isDirectory()) {
              walk(full, rel);
            } else if (canRead(rel)) {
              let content;
              try { content = readRegularUtf8(full, policy.maxFileBytes); } catch { continue; }
              const lines = content.split("\n");
              for (let idx = 0; idx < lines.length; idx++) {
                const line = lines[idx];
                const hit = regex ? regex.test(line) : line.includes(args.pattern);
                if (hit) {
                  matches.push({ path: rel, line: idx + 1, text: line.slice(0, 300) });
                  if (matches.length >= maxMatches) return;
                }
              }
            }
          }
        };
        walk(sub.abs, sub.clean === "." ? "" : sub.clean);
        return { matches };
      }
      case "write_file": {
        const { clean, abs } = resolveWorkspaceTarget(rootReal, args.path, { mustExist: false });
        if (matchesAny(clean, policy.lockedPaths)) throw new Error(`Path ${clean} is locked and immutable`);
        if (!canWrite(clean)) throw new Error(`Write denied by policy for ${clean}`);
        if (typeof args.content !== "string" || Buffer.byteLength(args.content, "utf8") > policy.maxFileBytes) {
          throw new Error("Invalid or oversized write content");
        }
        let beforeSha256 = null;
        if (existsSync(abs)) {
          const st = lstatSync(abs);
          if (st.isSymbolicLink()) throw new Error("Refusing to overwrite symlink");
          beforeSha256 = sha256(readRegularUtf8(abs, policy.maxFileBytes));
        }
        mkdirSync(dirname(abs), { recursive: true });
        writeFileSync(abs, args.content, { encoding: "utf8" });
        const afterSha256 = sha256(args.content);
        reads.set(clean, afterSha256);
        writes.set(clean, { path: clean, beforeSha256, afterSha256 });
        return { path: clean, beforeSha256, afterSha256 };
      }
      case "edit_file": {
        const { clean, abs } = resolveWorkspaceTarget(rootReal, args.path, { mustExist: true });
        if (matchesAny(clean, policy.lockedPaths)) throw new Error(`Path ${clean} is locked and immutable`);
        if (!canWrite(clean)) throw new Error(`Write denied by policy for ${clean}`);
        const prior = reads.get(clean);
        if (!prior) throw new Error(`Edit requires a prior read of ${clean}`);
        const current = readRegularUtf8(abs, policy.maxFileBytes);
        const beforeSha256 = sha256(current);
        if (args.expectedSha256 !== prior || args.expectedSha256 !== beforeSha256) {
          throw new Error(`Stale expectedSha256 for ${clean}`);
        }
        if (typeof args.oldText !== "string" || !args.oldText || typeof args.newText !== "string") {
          throw new Error("Invalid edit replacement text");
        }
        if (current.split(args.oldText).length !== 2) {
          throw new Error("oldText must appear exactly once in target file");
        }
        const next = current.replace(args.oldText, () => args.newText);
        if (Buffer.byteLength(next, "utf8") > policy.maxFileBytes) throw new Error("Edited file exceeds maxFileBytes");
        writeFileSync(abs, next, { encoding: "utf8" });
        const afterSha256 = sha256(next);
        reads.set(clean, afterSha256);
        writes.set(clean, { path: clean, beforeSha256, afterSha256 });
        return { path: clean, beforeSha256, afterSha256 };
      }
      case "run_command": {
        const executable = String(args.executable || "");
        const cmdArgs = Array.isArray(args.args) ? args.args.map(String) : null;
        if (!executable || !cmdArgs) throw new Error("run_command requires executable and args array");
        const rule = policy.allowedCommands.find((c) => c.executable === executable);
        if (!rule) throw new Error(`Executable ${executable} is not allowlisted`);
        if (Array.isArray(rule.argsPrefixes) && rule.argsPrefixes.length > 0) {
          const okPrefix = rule.argsPrefixes.some((prefix) =>
            prefix.every((seg, i) => typeof cmdArgs[i] === "string" && (cmdArgs[i] === seg || cmdArgs[i].startsWith(seg)))
          );
          if (!okPrefix) throw new Error(`Command arguments for ${executable} are not allowlisted`);
        }
        const started = Date.now();
        let exitCode = 0;
        let stdout = "";
        let stderr = "";
        try {
          const out = await execFileAsync(executable, cmdArgs, {
            cwd: rootReal,
            env: scrubEnvironment(rule.env),
            timeout: policy.timeoutMs,
            maxBuffer: 8 * 1024 * 1024,
            encoding: "utf8",
          });
          stdout = out.stdout || "";
          stderr = out.stderr || "";
        } catch (err) {
          exitCode = Number.isInteger(err?.code) ? err.code : 1;
          stdout = String(err?.stdout || "");
          stderr = String(err?.stderr || err?.message || "");
        }
        const combined = `exit=${exitCode}\n${stdout}\n${stderr}`.trim();
        const logArtifact = recordArtifact(`cmd-${callCount}-${sha256(combined).slice(0, 8)}.log`, combined);
        if (exitCode === 0) testsPassed = true;
        const result = {
          executable,
          args: cmdArgs,
          exitCode,
          durationMs: Date.now() - started,
          stdout: capText(stdout),
          stderr: capText(stderr),
          outputSha256: sha256(combined),
          ...(logArtifact ? { artifact: logArtifact } : {}),
        };
        if (exitCode !== 0) {
          const err = new Error(`Command exited with code ${exitCode}`);
          err.commandResult = result;
          throw err;
        }
        return result;
      }
      case "browser_check": {
        if (typeof capabilities.browserRunner !== "function") {
          throw new Error("Browser capability not wired by controller");
        }
        let parsed;
        try { parsed = new URL(args.url); } catch { throw new Error("Invalid browser URL"); }
        if (!policy.allowedOrigins.includes(parsed.origin)) {
          throw new Error(`Browser origin ${parsed.origin} is outside allowedOrigins`);
        }
        const res = await capabilities.browserRunner({
          url: parsed.toString(),
          actions: Array.isArray(args.actions) ? args.actions : [],
        });
        if (res?.screenshotBase64 && artifactReal) {
          recordArtifact(`browser-${callCount}.png`, Buffer.from(res.screenshotBase64, "base64"));
        }
        return res;
      }
      case "api_request": {
        let parsed;
        try { parsed = new URL(args.url); } catch { throw new Error("Invalid API URL"); }
        const matchedBase = policy.allowedApiBaseUrls.some((base) => parsed.toString().startsWith(base));
        if (!matchedBase) throw new Error(`API URL ${parsed.origin} is outside allowedApiBaseUrls`);
        if (isBlockedPrivateIp(parsed.hostname) && !policy.allowedApiBaseUrls.some((b) => b.includes(parsed.hostname))) {
          throw new Error("Private/metadata IP API target denied");
        }
        const fetchFn = capabilities.fetchImpl || fetch;
        const res = await fetchFn(parsed.toString(), {
          method: args.method || "GET",
          headers: args.headers && typeof args.headers === "object" ? args.headers : {},
          body: ["POST", "PUT", "PATCH"].includes(args.method) ? args.body : undefined,
          redirect: "error",
          signal: AbortSignal.timeout(Math.min(30000, policy.timeoutMs)),
        });
        const bodyText = capText(await res.text());
        return { status: res.status, ok: res.ok, body: bodyText, bodySha256: sha256(bodyText) };
      }
      case "db_query": {
        if (typeof capabilities.dbRunner !== "function") {
          throw new Error("Database runner capability not wired by controller");
        }
        const sql = String(args.sql || "").trim();
        if (!sql) throw new Error("Empty SQL query");
        const upper = sql.replace(/\s+/g, " ").toUpperCase();
        if (/\b(DROP|TRUNCATE)\b/.test(upper)) {
          throw new Error("Destructive DDL statement denied by DB policy");
        }
        if (policy.allowedDbMode === "readonly" && !/^(SELECT|WITH|EXPLAIN)\b/.test(upper)) {
          throw new Error("Read-only DB policy permits only SELECT/WITH/EXPLAIN");
        }
        if (/\b(DELETE|UPDATE)\b/.test(upper) && !/\bWHERE\b/.test(upper)) {
          throw new Error("Unguarded UPDATE/DELETE without WHERE denied");
        }
        return await capabilities.dbRunner({
          sql,
          params: Array.isArray(args.params) ? args.params : [],
          tenantId: args.tenantId || null,
        });
      }
      case "capture_artifact": {
        const saved = recordArtifact(args.name, String(args.content ?? ""));
        if (!saved) throw new Error("artifactRoot not configured");
        return saved;
      }
      case "create_or_update_pr": {
        if (typeof capabilities.prController !== "function") {
          throw new Error("PR controller capability not wired");
        }
        if (policy.requireTestsPassedBeforePr && !testsPassed) {
          throw new Error("PR creation denied until at least one passing test run is observed");
        }
        const files = Array.isArray(args.files) ? args.files.map(assertValidRelPath) : [];
        if (!files.length) throw new Error("PR requires explicit non-empty file list");
        for (const f of files) {
          if (matchesAny(f, policy.lockedPaths)) {
            throw new Error(`PR includes locked immutable file ${f}`);
          }
        }
        return await capabilities.prController({
          branch: String(args.branch || ""),
          base: String(args.base || ""),
          title: String(args.title || ""),
          body: String(args.body || ""),
          files,
          writes: [...writes.values()],
        });
      }
      default:
        throw new Error(`Unknown tool ${name}`);
    }
  }

  return Object.freeze({
    policy: Object.freeze({ ...policy }),
    toolSchemas() {
      return enabledToolNames().map((name) => ({
        type: "function",
        function: {
          name,
          description: TOOL_CATALOG[name].description,
          parameters: TOOL_CATALOG[name].parameters,
        },
      }));
    },
    async execute(name, args = {}) {
      callCount++;
      const seq = callCount;
      const started = Date.now();
      if (callCount > policy.maxCalls) {
        const error = `Tool call budget exceeded (${policy.maxCalls})`;
        recordAudit(seq, name, args, false, Date.now() - started, { error });
        return { ok: false, error };
      }
      try {
        const result = await runInternal(name, args);
        recordAudit(seq, name, args, true, Date.now() - started, result);
        return { ok: true, result };
      } catch (err) {
        const error = String(err?.message || "Tool execution failed");
        const payload = err?.commandResult ? { error, ...err.commandResult } : { error };
        recordAudit(seq, name, args, false, Date.now() - started, payload);
        return { ok: false, error, ...(err?.commandResult ? { result: err.commandResult } : {}) };
      }
    },
    audit() {
      const snapshot = entries.map((e) => ({ ...e }));
      return {
        schema: "ai-org-tool-audit/v1",
        callCount: entries.length,
        testsPassed,
        writes: [...writes.values()],
        artifacts: [...artifacts.values()],
        entries: snapshot,
        auditHash: sha256(canonicalJson({ writes: [...writes.values()], entries: snapshot })),
      };
    },
  });
}
