import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const failure=(exitCode,kind,failureReason,failureSource)=>({exitCode,kind,failureReason,failureSource});
export function classifyWorkerResult({ processCode, jsonl, stderr = "", toolMode = "readonly" }) {
  if (processCode === 124) return failure(124, "execution-boundary", "exit-124", "process");
  if (processCode === 137) return failure(137, "execution-boundary", "exit-137", "process");
  let final = null, toolUses = 0;
  try {
    for (const line of jsonl.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const event = JSON.parse(line);
      if (event.type === "result") final = event;
      if (event.type === "assistant" && Array.isArray(event.message?.content)) toolUses += event.message.content.filter(c => c?.type === "tool_use").length;
    }
  } catch { return failure(processCode || 1,"failed","malformed-jsonl","jsonl"); }
  if (final?.subtype === "error_max_turns") return failure(processCode || 1, "execution-boundary", "turn-limit", "result");
  if (!processCode && final?.subtype === "success" && final?.is_error === false) {
    // A standard execution must actually invoke a tool. Read-only reports are different.
    if (toolMode === "standard" && toolUses === 0) return failure(1,"incomplete","tool-use-missing","result");
    return { exitCode: 0, kind: "completed" };
  }
  const exitCode = processCode || 1;
  // Only fixed enumerations leave this classifier. Never publish raw provider
  // frames, error strings, CLI stderr or model transcripts.
  const resultDetail=final?.is_error === true && typeof final.result === "string" ? final.result : "";
  const known=[
    ["output-limit",/response exceeded the \d+ output token maximum|output token ceiling exhausted/i],
    ["request-too-large",/\bHTTP\s+413\b/i],
    ["transient-quota",/\bHTTP\s+429\b/i],
    ["request-too-large",/request too large for model|input tokens per minute.*limit/i],
    ["transient-quota",/rate_limit_exceeded|too many requests|rate limit|tokens per minute/i]
  ];
  for(const [kind,pattern] of known){
    if(pattern.test(resultDetail))return failure(exitCode,kind,kind,"result");
    if(pattern.test(stderr))return failure(exitCode,kind,kind,"stderr");
  }
  if(!final)return failure(exitCode,"failed","missing-final-result","jsonl");
  if(final.is_error===true)return failure(exitCode,"failed","explicit-error-unclassified","result");
  if(processCode)return failure(exitCode,"failed","process-nonzero","process");
  return failure(exitCode,"failed","unexpected-final-state","result");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = p => { try { return readFileSync(p, "utf8"); } catch { return ""; } };
  const [, , code, jsonl, stderr, toolMode] = process.argv;
  console.log(JSON.stringify(classifyWorkerResult({ processCode: Number(code) || 0, jsonl: read(jsonl), stderr: read(stderr), toolMode })));
}
