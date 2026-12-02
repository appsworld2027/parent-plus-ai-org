#!/usr/bin/env node
// Select authenticated prior runtime evidence for the same item, stage and mode.
// The caller has paginated the issue history; age is not a reliability boundary.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function selectPriorAttempt(comments, {stage, mode, run, attempt}) {
  if (!Array.isArray(comments) || !/^ai:[a-z-]+$/.test(stage) || !/^(standard|readonly)$/.test(mode)
      || !/^\d+$/.test(String(run)) || !/^\d+$/.test(String(attempt))) throw Error("Invalid prior-attempt inputs");
  const pattern = /^<!-- ai-org:runtime:v1 state=(started|executing|completed|failed|blocked|paused|claimed|dispatch_failed) stage=(ai:[a-z-]+) run=(\d+) attempt=(\d+) mode=(standard|readonly)(?: source=\d+)? -->$/;
  const records = comments.flatMap(c => {
    if (c?.user?.login !== "github-actions[bot]" || c.user.type !== "Bot" || !Number.isSafeInteger(c.id) || typeof c.body !== "string") return [];
    const match = c.body.split(/\r?\n/)[0].match(pattern);
    if (!match || match[2] !== stage || match[5] !== mode || (match[3] === String(run) && match[4] === String(attempt))) return [];
    return [{comment:c,state:match[1],run:match[3],attempt:match[4]}];
  }).sort((a,b)=>a.comment.id-b.comment.id);
  const latest = records.at(-1);
  if (!latest) return "";
  if (latest.state === "completed") return "";
  // An interrupted attempt is evidence to reconcile, never permission to replay writes.
  return latest.comment.body;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [file,stage,mode,run,attempt] = process.argv.slice(2);
    process.stdout.write(selectPriorAttempt(JSON.parse(readFileSync(file,"utf8")),{stage,mode,run,attempt}));
  } catch (error) { console.error(String(error.message)); process.exitCode = 1; }
}
