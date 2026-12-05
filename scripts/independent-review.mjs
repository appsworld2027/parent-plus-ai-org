import { appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const API = "https://api.github.com";

function normalizeLogin(value) {
  return String(value || "").trim().toLowerCase();
}

/**
 * Accept one independent approval only when it is tied to the exact current
 * PR head. Exclude the PR author, every PR commit author/committer and bots.
 * A later review by the same reviewer supersedes that reviewer's earlier
 * state. Any current-head CHANGES_REQUESTED review keeps the gate closed.
 */
export function evaluateIndependentReview({ reviews = [], commits = [], headSha, prAuthor }) {
  const expectedHead = String(headSha || "").toLowerCase();
  const author = normalizeLogin(prAuthor);
  if (!/^[a-f0-9]{40}$/.test(expectedHead) || !author) {
    return { approved: false, reviewer: "", commitSha: expectedHead, reason: "Missing or invalid exact PR head SHA or PR author; fail closed." };
  }

  const contributors = new Set([author]);
  for (const commit of commits) {
    for (const login of [commit?.author?.login, commit?.committer?.login]) {
      const normalized = normalizeLogin(login);
      if (normalized) contributors.add(normalized);
    }
  }

  const currentHeadReviews = reviews.filter(review => {
    const login = normalizeLogin(review?.user?.login);
    const submittedAt = Date.parse(review?.submitted_at || "");
    return Boolean(
      login &&
      review?.user?.type === "User" &&
      !contributors.has(login) &&
      String(review?.commit_id || "").toLowerCase() === expectedHead &&
      Number.isFinite(submittedAt)
    );
  }).sort((a, b) => {
    const delta = Date.parse(a.submitted_at) - Date.parse(b.submitted_at);
    if (delta !== 0) return delta;
    return Number(a.id || 0) - Number(b.id || 0);
  });

  const latestByReviewer = new Map();
  for (const review of currentHeadReviews) {
    latestByReviewer.set(normalizeLogin(review.user.login), review);
  }

  const latest = [...latestByReviewer.values()];
  const changesRequested = latest.filter(review => String(review.state || "").toUpperCase() === "CHANGES_REQUESTED");
  if (changesRequested.length) {
    return {
      approved: false,
      reviewer: "",
      commitSha: expectedHead,
      reason: "At least one independent reviewer has an outstanding CHANGES_REQUESTED review on the current PR head."
    };
  }

  const approvals = latest
    .filter(review => String(review.state || "").toUpperCase() === "APPROVED")
    .sort((a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at));
  if (!approvals.length) {
    return {
      approved: false,
      reviewer: "",
      commitSha: expectedHead,
      reason: "No independent APPROVED review exists for the exact current PR head."
    };
  }

  return {
    approved: true,
    reviewer: approvals[0].user.login,
    reviewId: approvals[0].id ?? null,
    commitSha: expectedHead,
    reason: "Independent reviewer approval is current for the exact PR head."
  };
}

async function fetchAllPages(url, token) {
  const items = [];
  let next = url;
  let pages = 0;
  while (next) {
    pages += 1;
    if (pages > 100) throw new Error("GitHub API pagination exceeded 100 pages; refusing incomplete review evidence.");
    const response = await fetch(next, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: "Bearer " + token,
        "X-GitHub-Api-Version": "2022-11-28"
      }
    });
    if (!response.ok) {
      throw new Error("GitHub API request failed (" + response.status + ") while verifying independent PR review; fail closed.");
    }
    const payload = await response.json();
    if (!Array.isArray(payload)) throw new Error("GitHub API returned an unexpected review/commit payload; fail closed.");
    items.push(...payload);
    const link = response.headers.get("link") || "";
    const match = link.match(/<([^>]+)>;\s*rel="next"/);
    next = match ? match[1] : "";
  }
  return items;
}

async function main() {
  const repository = process.env.GITHUB_REPOSITORY || "";
  const token = process.env.GITHUB_TOKEN || "";
  const number = Number(process.env.PR_NUMBER || 0);
  const author = process.env.PR_AUTHOR || "";
  const headSha = process.env.PR_HEAD_SHA || "";
  if (!/^[^/]+\/[^/]+$/.test(repository) || !token || !Number.isSafeInteger(number) || number < 1) {
    throw new Error("Missing GitHub repository/token/PR context; fail closed.");
  }

  const prefix = API + "/repos/" + repository + "/pulls/" + number;
  const [reviews, commits] = await Promise.all([
    fetchAllPages(prefix + "/reviews?per_page=100", token),
    fetchAllPages(prefix + "/commits?per_page=100", token)
  ]);
  const result = evaluateIndependentReview({ reviews, commits, headSha, prAuthor: author });

  const output = [
    "approved=" + String(result.approved),
    "reviewer=" + (result.reviewer || ""),
    "review_id=" + (result.reviewId || ""),
    "commit_sha=" + result.commitSha,
    "reason=" + result.reason
  ].join("\n") + "\n";
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, output);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      "### Independent contract-review evidence\n" +
      "- Result: **" + (result.approved ? "APPROVED" : "NOT APPROVED") + "**\n" +
      "- PR head: " + result.commitSha + "\n" +
      "- Reviewer: " + (result.reviewer || "none") + "\n" +
      "- Reason: " + result.reason + "\n"
    );
  }
  process.stdout.write("Independent review: " + (result.approved ? "APPROVED" : "NOT APPROVED") +
    "; exact head " + result.commitSha + "; reviewer " + (result.reviewer || "none") + ".\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch(error => {
    process.stderr.write(String(error?.message || error) + "\n");
    process.exit(1);
  });
}
