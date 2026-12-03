import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createToolBroker, policyForStage } from "../scripts/tool-broker.mjs";

const sha = (x) => createHash("sha256").update(x).digest("hex");

function setupWorkspace() {
  const root = mkdtempSync(join(tmpdir(), "tool-broker-"));
  const workspace = join(root, "repo");
  const artifacts = join(root, "artifacts");
  mkdirSync(join(workspace, "src"), { recursive: true });
  mkdirSync(join(workspace, "tests/acceptance"), { recursive: true });
  mkdirSync(join(workspace, ".git"), { recursive: true });
  mkdirSync(artifacts, { recursive: true });
  writeFileSync(join(workspace, "src/app.js"), "export const add = (a, b) => a - b;\n");
  writeFileSync(join(workspace, "tests/acceptance/app.test.js"), "import assert from 'node:assert/strict';\nimport { add } from '../../src/app.js';\nassert.equal(add(2, 3), 5);\n");
  writeFileSync(join(workspace, ".git/config"), "[core]\n\trepositoryformatversion = 0\n");
  return { root, workspace, artifacts };
}

test("tool-broker: exploration, read-before-edit, locked paths, and symlink/traversal defenses", async () => {
  const { root, workspace, artifacts } = setupWorkspace();
  try {
    const broker = createToolBroker({
      workspaceRoot: workspace,
      artifactRoot: artifacts,
      allowExploration: true,
      allowWrite: true,
      readGlobs: ["**/*"],
      writeGlobs: ["src/**", "tests/**"],
      lockedPaths: ["tests/acceptance/**"],
      allowCommand: true,
      allowedCommands: [{ executable: process.execPath, argsPrefixes: [["--test"], ["tests/"]] }],
      maxCalls: 20,
    });

    const listed = await broker.execute("list_files", { path: ".", depth: 3 });
    assert.equal(listed.ok, true);
    assert.match(listed.result.files.join("\n"), /src\/app\.js/);
    assert.doesNotMatch(listed.result.files.join("\n"), /\.git/);

    const searched = await broker.execute("search_text", { pattern: "export const add" });
    assert.equal(searched.ok, true);
    assert.equal(searched.result.matches.length, 1);
    assert.equal(searched.result.matches[0].path, "src/app.js");

    // Edit without prior read fails closed
    const editWithoutRead = await broker.execute("edit_file", {
      path: "src/app.js",
      oldText: "a - b",
      newText: "a + b",
      expectedSha256: sha("export const add = (a, b) => a - b;\n"),
    });
    assert.equal(editWithoutRead.ok, false);
    assert.match(editWithoutRead.error, /prior read/i);

    // Read then edit succeeds
    const readRes = await broker.execute("read_file", { path: "src/app.js" });
    assert.equal(readRes.ok, true);
    const editRes = await broker.execute("edit_file", {
      path: "src/app.js",
      oldText: "a - b",
      newText: "a + b",
      expectedSha256: readRes.result.sha256,
    });
    assert.equal(editRes.ok, true);
    assert.equal(readFileSync(join(workspace, "src/app.js"), "utf8"), "export const add = (a, b) => a + b;\n");

    // Locked acceptance tests cannot be edited or overwritten
    const readLocked = await broker.execute("read_file", { path: "tests/acceptance/app.test.js" });
    assert.equal(readLocked.ok, true);
    const tamperLocked = await broker.execute("edit_file", {
      path: "tests/acceptance/app.test.js",
      oldText: "5",
      newText: "-1",
      expectedSha256: readLocked.result.sha256,
    });
    assert.equal(tamperLocked.ok, false);
    assert.match(tamperLocked.error, /locked/i);

    // Path traversal & .git & symlink escapes denied
    assert.equal((await broker.execute("read_file", { path: "../secret" })).ok, false);
    assert.equal((await broker.execute("read_file", { path: ".git/config" })).ok, false);
    symlinkSync("/etc/passwd", join(workspace, "src/escape.txt"));
    assert.equal((await broker.execute("read_file", { path: "src/escape.txt" })).ok, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("tool-broker: allowlisted test execution scrubs credentials and captures logs", async () => {
  const { root, workspace, artifacts } = setupWorkspace();
  const prevSecret = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "super-secret-value";
  try {
    const broker = createToolBroker({
      workspaceRoot: workspace,
      artifactRoot: artifacts,
      allowExploration: true,
      allowWrite: true,
      readGlobs: ["**/*"],
      writeGlobs: ["src/**"],
      allowCommand: true,
      allowedCommands: [{ executable: process.execPath, argsPrefixes: [["tests/"], ["-e"]] }],
    });

    // Failing test before fix
    const failRun = await broker.execute("run_command", {
      executable: process.execPath,
      args: ["tests/acceptance/app.test.js"],
    });
    assert.equal(failRun.ok, false);
    assert.notEqual(failRun.result.exitCode, 0);

    // Fix the bug
    const r = await broker.execute("read_file", { path: "src/app.js" });
    await broker.execute("edit_file", {
      path: "src/app.js",
      oldText: "a - b",
      newText: "a + b",
      expectedSha256: r.result.sha256,
    });

    // Passing test after fix
    const passRun = await broker.execute("run_command", {
      executable: process.execPath,
      args: ["tests/acceptance/app.test.js"],
    });
    assert.equal(passRun.ok, true);
    assert.equal(passRun.result.exitCode, 0);

    // Verify credentials are scrubbed in child process
    const envCheck = await broker.execute("run_command", {
      executable: process.execPath,
      args: ["-e", "console.log(process.env.GROQ_API_KEY || 'SCRUBBED')"],
    });
    assert.equal(envCheck.ok, true);
    assert.equal(envCheck.result.stdout.trim(), "SCRUBBED");

    // Disallowed command blocked
    const badCmd = await broker.execute("run_command", {
      executable: "sh",
      args: ["-c", "echo pwned"],
    });
    assert.equal(badCmd.ok, false);
    assert.match(badCmd.error, /not allowlisted/i);

    const audit = broker.audit();
    assert.equal(audit.testsPassed, true);
    assert.ok(audit.entries.length >= 6);
    assert.match(audit.auditHash, /^[a-f0-9]{64}$/);
  } finally {
    if (prevSecret === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = prevSecret;
    rmSync(root, { recursive: true, force: true });
  }
});

test("tool-broker: browser, API, DB, artifact capture, and PR gates enforce strict boundaries", async () => {
  const { root, workspace, artifacts } = setupWorkspace();
  try {
    let prCalls = 0;
    const broker = createToolBroker(
      {
        workspaceRoot: workspace,
        artifactRoot: artifacts,
        allowExploration: true,
        allowWrite: true,
        readGlobs: ["**/*"],
        writeGlobs: ["src/**"],
        lockedPaths: ["tests/acceptance/**"],
        allowCommand: true,
        allowedCommands: [{ executable: process.execPath, argsPrefixes: [["tests/"]] }],
        allowBrowser: true,
        allowedOrigins: ["http://127.0.0.1:4173"],
        allowApi: true,
        allowedApiBaseUrls: ["http://127.0.0.1:4173/api"],
        allowDatabase: true,
        allowedDbMode: "readonly",
        allowPr: true,
        requireTestsPassedBeforePr: true,
      },
      {
        browserRunner: async ({ url }) => ({ url, status: 200, consoleErrors: [], title: "OK", screenshotBase64: Buffer.from("png").toString("base64") }),
        fetchImpl: async (url) => new Response(JSON.stringify({ ok: true, url }), { status: 200, headers: { "content-type": "application/json" } }),
        dbRunner: async ({ sql }) => ({ rows: [{ count: 1 }], sql }),
        prController: async (payload) => { prCalls++; return { number: 42, url: "https://github.com/example/repo/pull/42", headSha: "a".repeat(40), ...payload }; },
      }
    );

    // PR denied before tests pass
    const prEarly = await broker.execute("create_or_update_pr", {
      branch: "ai/build-fix",
      base: "main",
      title: "Fix add",
      body: "Fixes addition",
      files: ["src/app.js"],
    });
    assert.equal(prEarly.ok, false);
    assert.match(prEarly.error, /passing test/i);

    // Browser origin guard
    assert.equal((await broker.execute("browser_check", { url: "https://evil.example.com" })).ok, false);
    const browserOk = await broker.execute("browser_check", { url: "http://127.0.0.1:4173/inbox" });
    assert.equal(browserOk.ok, true);
    assert.equal(browserOk.result.status, 200);

    // API guard
    assert.equal((await broker.execute("api_request", { method: "GET", url: "http://169.254.169.254/latest/meta-data" })).ok, false);
    const apiOk = await broker.execute("api_request", { method: "GET", url: "http://127.0.0.1:4173/api/health" });
    assert.equal(apiOk.ok, true);
    assert.equal(apiOk.result.status, 200);

    // DB guard
    assert.equal((await broker.execute("db_query", { sql: "DROP TABLE users" })).ok, false);
    assert.equal((await broker.execute("db_query", { sql: "INSERT INTO notes(body) VALUES ('x')" })).ok, false);
    const dbOk = await broker.execute("db_query", { sql: "SELECT count(*) FROM notes WHERE tenant_id = $1", params: ["t1"], tenantId: "t1" });
    assert.equal(dbOk.ok, true);

    // Artifact capture
    const cap = await broker.execute("capture_artifact", { name: "summary.json", content: JSON.stringify({ status: "ready" }) });
    assert.equal(cap.ok, true);
    assert.match(cap.result.sha256, /^[a-f0-9]{64}$/);

    // Fix & run tests then create PR
    const r = await broker.execute("read_file", { path: "src/app.js" });
    await broker.execute("edit_file", { path: "src/app.js", oldText: "a - b", newText: "a + b", expectedSha256: r.result.sha256 });
    const run = await broker.execute("run_command", { executable: process.execPath, args: ["tests/acceptance/app.test.js"] });
    assert.equal(run.ok, true);

    const prOk = await broker.execute("create_or_update_pr", {
      branch: "ai/build-fix",
      base: "main",
      title: "Fix add",
      body: "Fixes addition",
      files: ["src/app.js"],
    });
    assert.equal(prOk.ok, true);
    assert.equal(prOk.result.number, 42);
    assert.equal(prCalls, 1);

    // policyForStage sets read-only boundaries for reviewer stages
    const reviewPolicy = policyForStage({ stage: "ai:review", role: "rex-reviewer", workspaceRoot: workspace });
    assert.equal(reviewPolicy.allowWrite, false);
    assert.equal(reviewPolicy.allowPr, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
