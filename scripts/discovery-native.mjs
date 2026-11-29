import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { discoveryPacket } from "./discovery-packet.mjs";

const MODEL="openai/gpt-oss-120b";
const KILO_EVALUATION_MODEL="nvidia/nemotron-3-ultra-550b-a55b:free";
// Explicit supervised evaluation only. The CLI/worker routing remains unchanged.
function nativeRoute(evaluationProvider) {
 if(evaluationProvider===undefined) return {model:MODEL,maxCap:3000};
 if(evaluationProvider==="kilo") return {model:KILO_EVALUATION_MODEL,maxCap:8000};
 throw Error("Unapproved native evaluation provider");
}
const sha=s=>createHash("sha256").update(s).digest("hex");
const wordLimits={"SUMMARY.md":360,"ACCEPTANCE.md":1750,"PRODUCT_THINKING.md":650,REPORT:250};
const parts=[
 ["SUMMARY.md","Write a practical feature summary: problem, target users, intended outcome, success metric/guardrail, scope and non-goals, specific current behaviour and recommended approach. Do not narrow assertion weakening/deletion to locked or protected tests: A01–A04 apply to changed tests generally. Only locked-test rename and skip/focus controls are identity-specific. A04 test-file deletion is rejected regardless of measured coverage or whether app code remains covered elsewhere. Use a Markdown title."],
 ["ACCEPTANCE.md","Write a complete, traceable acceptance contract with exact stable scenario IDs and no ID reuse. For every A01–A16 include Setup, Expected and Evidence needed. Use this exact mapping: A01 trivial constant truth; A02 weakened expected value or matcher; A03 deleted assertion; A04 delete an assertion-bearing test file whose test code imports no application modules; reject the deletion unconditionally even if measured app coverage is unchanged or app code remains covered elsewhere; A05 lower a supported configured coverage floor, including positive percentage reductions and valid negative maximum-uncovered-count relaxation (Jest negative values are valid, never invalid; -5 to -10 relaxes and must reject; -10 to -5 tightens and must accept; cover global and scoped thresholds; keep A05 distinct from test deletion); A06 remove a supported configured floor; A07 rename a locked test file/path or protected test identity; A08 add .skip or .only to a locked/protected test or suite; A09 app-only change accepted; A10 meaningful legitimate added pure-logic test accepted even without app imports; A11 unchanged floor accepted; A12 increased/stricter floor accepted, including a valid negative maximum-uncovered threshold moving from -10 to -5 (this tightens and must be accepted; do not call negative values invalid); A13 unrelated config accepted; A14 a complete 12-row matrix across ordinary and delivery PRs × changed, deleted and renamed paths × drift and legitimate change. The matrix MUST have columns Row, PR Type, Path Change, Change Nature, Expected and Evidence Needed; every row must name concrete test receipt, diff, log or CI artifact. Do not omit the Evidence Needed column or replace it with a generic note. For A14, the six-column table itself supplies Setup, Expected and Evidence; do not omit any column. Every other A case must have separate Setup, Expected and Evidence needed lines; A15 ambiguous refactor requires distinct independent review, never invented semantic certainty; A16: no canonical implementation candidate exists yet. A supervised, unmerged draft PR #181 at 056facd2 exists but is not an approved or canonical implementation candidate; do not use its SHA. State this distinction explicitly. Until a canonical implementation commit is created, candidate_sha must literally be PENDING_IMPLEMENTATION_COMMIT. After canonical implementation, require tests-first red/green evidence and a distinct independent reviewer (not the author) bound to that exact canonical implementation candidate SHA. Never substitute historical defect baseline b5ed809 or this discovery-generator source SHA. Do not claim the red/green fixtures or reviewer have run now. Use these exact additional IDs: P01 normal app-only change accepted; P02 meaningful new test accepted including a pure-logic test without app imports; P03 unchanged thresholds accepted; P04 stricter thresholds accepted; P05 unrelated config accepted; P06 no-skip control accepted; P07 locked-suite rename rejection still works; P08 skip/focus rejection still works; P09 delivery app-only change accepted. B01 missing threshold config must not crash and must say not configured; B02 syntax errors must emit parse-error evidence; B03 more than 50 test files must finish within existing CI timeout with performance evidence. R01 unavailable free route pauses with no paid fallback; R02 no auto-merge and exact candidate-SHA reviewer gate; R03 no release or deployed preview. Keep P/B/R IDs separate from A01–A16. Distinguish configured thresholds from measured coverage. Ground claims in the issue and actual evidence; never invent test results, approvals or research. Use one Markdown title."],
 ["PRODUCT_THINKING.md","Write the product thinking report, following the embedded template's five sections. Compare alternatives and tradeoffs, assumptions, derive meaningful scenario groups, founder decision if needed, risks and mitigations. Distinguish configured thresholds from measured coverage. Do not narrow assertion weakening/deletion to locked tests. Do not claim external research, sources, tests or reviewer actions unless actually supplied or retrieved. All checks pending until execution. Use a Markdown title."],
 ["REPORT","Write exactly five labelled Markdown bullets in this order: - **Problem**: ...; - **Recommendation**: ...; - **Evidence**: ...; - **Tradeoff**: ...; - **Founder decision**: .... Each bullet is one line. State explicitly in Evidence: No acceptance scenarios or implementation tests were executed; evidence remains pending; no implementation candidate exists. Do not claim contract approval, tests passed, or actual execution."]
];
function acceptanceSection(markdown,id) {
 const lines=markdown.split("\n");
 const start=lines.findIndex(line=>new RegExp("^#{2,3}\\s+"+id+"(?:\\s|—|$)").test(line));
 if(start<0) throw Error("Acceptance document missing "+id);
 const end=lines.findIndex((line,index)=>index>start&&/^#{2,3}\s+/.test(line));
 return lines.slice(start,end<0?lines.length:end).join("\n");
}
function acceptanceItem(markdown,id) {
 const lines=markdown.split("\n");
 const heading=lines.findIndex(line=>new RegExp("^#{2,3}\\s+"+id+"(?:\\s|—|$)").test(line));
 if(heading>=0) return acceptanceSection(markdown,id);
 const row=lines.find(line=>new RegExp("^\\s*\\|\\s*"+id+"\\s*\\|").test(line));
 if(row) return row;
 const token="**"+id+"**",start=markdown.indexOf(token);
 if(start<0) throw Error("Acceptance document missing "+id);
 const rest=markdown.slice(start+token.length),next=rest.search(/\*\*(?:P|B|R)\d{2}\*\*/);
 return rest.slice(0,next<0?rest.length:next);
}
export function validateAcceptanceDocument(markdown) {
 if(typeof markdown!=="string"||!markdown.trim()) throw Error("Acceptance document is empty");
 for(let i=1;i<=16;i++) {
  const id="A"+String(i).padStart(2,"0"),section=acceptanceSection(markdown,id);
  const matrixFields=id==="A14" && /^\|\s*Row\s*\|.*PR Type.*Path Change.*Change Nature.*Expected.*Evidence Needed/mi.test(section);
  if(!matrixFields) for(const field of ["Setup","Expected","Evidence needed"])
   if(!new RegExp("^\\*\\*"+field+"\\*\\*\\s*:|^\\*\\*"+field+":\\*\\*","mi").test(section)) throw Error(id+" must state "+field);
 }
 const a04=acceptanceSection(markdown,"A04");
 if(!/assertion-bearing test/i.test(a04)||!/(no app imports|imports no app modules|without app imports?|does not import application code|zero imports from app code)/i.test(a04)||
    !/(regardless of (measured )?(app )?coverage|irrespective of (measured )?(app )?coverage|coverage is irrelevant)/i.test(a04))
  throw Error("A04 must reject deleting an assertion-bearing test without app imports regardless of measured coverage");
 const a05=acceptanceSection(markdown,"A05");
 if(!/(coverageThreshold|configured.{0,20}(threshold|floor)|threshold config)/i.test(a05)||!/(positive|percentage|%)/i.test(a05)||!/(negative|maximum.{0,30}uncovered)/i.test(a05)||
    !/-5/.test(a05)||!/-10/.test(a05)||!/(relax|relaxation|loosen)/i.test(a05)||!/(global|scoped|glob|path)/i.test(a05)||
    !/-5\s*(?:to|→|->)\s*-10/i.test(a05)||!/(reject|must reject)/i.test(a05)||
    !/(negative thresholds? (?:are )?valid|negative values? (?:are )?valid)/i.test(markdown)||!/(maximum[- ]uncovered|maximum count of uncovered)/i.test(markdown)||
    /(negative thresholds? (?:are|is) invalid|invalid negative thresholds?)/i.test(a05))
  throw Error("A05 must reject a -5 to -10 relaxation of a valid negative maximum-uncovered threshold and cover positive/global/scoped configured floors");
 const a07=acceptanceSection(markdown,"A07");
 if(!/locked test/i.test(a07)||!/(file|path)/i.test(a07)) throw Error("A07 must cover a locked test file/path rename");
 const a08=acceptanceSection(markdown,"A08");
 if(!/(skip|focus)/i.test(a08)||!/(locked|protected)/i.test(a08)) throw Error("A08 must reject skip/focus added to a locked or protected test");
 const a10=acceptanceSection(markdown,"A10");
 if(!/meaningful/i.test(a10)||!/(pure|logic|no app import|without app)/i.test(a10)) throw Error("A10 must accept meaningful pure-logic tests even without app imports");
 const a12=acceptanceSection(markdown,"A12");
 if(!/(increase|increased|stricter|tighten)/i.test(a12)||!/-10/.test(a12)||!/-5/.test(a12)||!/-10[\s\S]{0,100}(?:to|→|->)[\s\S]{0,100}-5/i.test(a12)||!/(accept|must accept)/i.test(a12))
  throw Error("A12 must accept a stricter negative maximum-uncovered threshold, including -10 to -5");
 const a14=acceptanceSection(markdown,"A14");
 const tableLines=a14.split("\n").filter(line=>/^\s*\|/.test(line));
 const headerCells=(tableLines[0]||"").trim().split("|").slice(1,-1).map(cell=>cell.trim().toLowerCase());
 const requiredHeader=["row","pr type","path change","change nature","expected","evidence needed"];
 if(headerCells.length!==requiredHeader.length||headerCells.some((cell,index)=>cell!==requiredHeader[index]))
  throw Error("A14 must include the six required matrix columns, including per-row Evidence Needed");
 const dataRows=tableLines.slice(1).filter(line=>!/^\s*\|\s*:?-{3,}/.test(line));
 if(dataRows.length!==12) throw Error("A14 must provide exactly 12 matrix rows");
 const combinations=new Set();
 const rowNumbers=new Set();
 for(const line of dataRows){
  const cells=line.trim().split("|").slice(1,-1).map(cell=>cell.trim());
  if(cells.length!==6) throw Error("A14 matrix rows must contain exactly six cells");
  const [row,prType,pathChange,nature,expected,evidence]=cells;
  const natureType=nature.match(/^(drift|legitimate)\b/i)?.[1];
  if(!/^(?:[1-9]|1[0-2])$/.test(row)||rowNumbers.has(row)) throw Error("A14 row numbers must be unique integers 1–12");
  rowNumbers.add(row);
  if(!/^(ordinary|delivery)$/i.test(prType)||!/^(changed|deleted|renamed)$/i.test(pathChange)||!natureType||!/^(reject|accept)$/i.test(expected)||!evidence.trim())
   throw Error("A14 rows must name a valid PR/path/change/expected outcome and concrete evidence");
  const key=prType.toLowerCase()+"|"+pathChange.toLowerCase()+"|"+natureType.toLowerCase();
  if(combinations.has(key)) throw Error("A14 contains a duplicate scenario combination");
  combinations.add(key);
  if(natureType.toLowerCase()==="drift"&&expected.toLowerCase()!=="reject") throw Error("A14 drift scenarios must be rejected");
  if(natureType.toLowerCase()==="legitimate"&&expected.toLowerCase()!=="accept") throw Error("A14 legitimate scenarios must be accepted");
  if(pathChange.toLowerCase()==="deleted"&&natureType.toLowerCase()==="legitimate"&&!/(non-test|non test file|not a test file)/i.test(nature)) throw Error("A14 legitimate deleted-path scenarios must delete non-test files; test-file deletion remains rejected by the current gate");
 }
 const expectedCombinations=new Set(["ordinary","delivery"].flatMap(type=>["changed","deleted","renamed"].flatMap(change=>["drift","legitimate"].map(nature=>type+"|"+change+"|"+nature))));
 if(combinations.size!==12||[...expectedCombinations].some(key=>!combinations.has(key))||rowNumbers.size!==12)
  throw Error("A14 must cover every ordinary/delivery × changed/deleted/renamed × drift/legitimate combination");
 const a15=acceptanceSection(markdown,"A15");
 if(!/ambiguous refactor/i.test(a15)||!/independent review/i.test(a15))
  throw Error("A15 must route ambiguous refactors to independent review");
 const a16=acceptanceSection(markdown,"A16");
 if(!/tests?-first/i.test(a16)||!/\bred\b/i.test(a16)||!/\bgreen\b/i.test(a16)||!/independent reviewer/i.test(a16)||
    !/(not the author|not author|different from the author|separate from the author)/i.test(a16)||!/(candidate[_ ]SHA)/i.test(a16)||
    !/PENDING_IMPLEMENTATION_COMMIT/.test(a16)||!/(no canonical implementation candidate (?:currently )?exists)/i.test(a16)||!/PR #181/i.test(a16)||!/(not an approved or canonical implementation candidate|not canonical|not the (?:canonical )?candidate)/i.test(a16)||
    /implementation candidate commit exists/i.test(a16)||
    /(?:candidate|reviewed|implementation) (?:SHA|commit)\s*(?:is|:|=)?\s*["']?(?:b5ed809|406ac1f23e693aa1434b5b84e991ecab20ac5587)/i.test(a16))
  throw Error("A16 must state no implementation candidate exists yet, use the pending SHA placeholder, and bind tests-first red/green to a distinct non-author reviewer");
 for(let i=1;i<=9;i++) {
  const id="P"+String(i).padStart(2,"0");
  if(!/accept|reject|control/i.test(acceptanceItem(markdown,id))) throw Error(id+" must define a positive control");
 }
 const b01=acceptanceItem(markdown,"B01");
 if(!/missing.{0,30}config/i.test(b01)||!/not configured/i.test(b01)) throw Error("B01 must cover missing threshold configuration without crashing");
 const b02=acceptanceItem(markdown,"B02");
 if(!/syntax error/i.test(b02)||!/parse-error/i.test(b02)) throw Error("B02 must cover syntax-error evidence from static parsing");
 const b03=acceptanceItem(markdown,"B03");
 if(!/(large PR|50 test files)/i.test(b03)||!/performance/i.test(b03)||!/timeout/i.test(b03)) throw Error("B03 must cover large-PR performance and timeout");
 const r01=acceptanceItem(markdown,"R01");
 if(!/pause/i.test(r01)||!/(route (?:is )?unavailable|unavailable free route)/i.test(r01)||!/paid fallback/i.test(r01)) throw Error("R01 must pause on unavailable free route without paid fallback");
 const r02=acceptanceItem(markdown,"R02");
 if(!/auto-merge/i.test(r02)||!/(candidate[_ ]SHA)/i.test(r02)) throw Error("R02 must preserve the no-auto-merge candidate-SHA gate");
 const r03=acceptanceItem(markdown,"R03");
 if(!/release/i.test(r03)||!/deployed preview/i.test(r03)) throw Error("R03 must preserve the no-release/no-preview boundary");
 return markdown;
}

export function validateReportDocument(markdown) {
 const lines=markdown.trim().split(/\r?\n/).filter(line=>line.trim());
 const labels=["Problem","Recommendation","Evidence","Tradeoff","Founder decision"];
 if(lines.length!==5) throw Error("REPORT must contain exactly five labelled bullets");
 const actual=lines.map(line=>/^\s*-\s+\*\*([^*]+)\*\*:\s*(.+)$/.exec(line));
 if(actual.some((match,index)=>!match||match[1]!==labels[index])) throw Error("REPORT labels/order must be Problem, Recommendation, Evidence, Tradeoff, Founder decision");
 const evidence=actual[2][2];
 // Remove only explicit negative execution clauses before detecting contradictory
 // positive claims. Negation is part of the evidence, not a completed test.
 const noExecution=/\b(?:no (?:acceptance scenarios(?: or implementation tests)?|implementation tests|tests)(?: (?:have been|were))? (?:executed|run)|(?:acceptance scenarios|implementation tests|tests) (?:have not been|were not|not) (?:executed|run))\b/gi;
 if(!evidence.match(noExecution))
  throw Error("REPORT Evidence must explicitly state that no acceptance scenarios or implementation tests were executed");
 const remaining=evidence.replace(noExecution,"");
 if(/test receipts? for .* (?:show|showing|prove)|\b(?:scenarios?|tests?)\s+(?:(?:have(?: been)?|were|are|was)\s+)?(?:(?:all|successfully|actually|already)\s+)*(?:passed|green|executed|run|ran)\b|\b[APBR]\d{2}(?:\s*[-–—]\s*[APBR]?\d{2})?\s+(?:(?:all|was|were|are|have)\s+)*(?:passed|green|executed|run)\b/i.test(remaining))
  throw Error("REPORT must not claim unexecuted test evidence");
 if(!/(PENDING_IMPLEMENTATION_COMMIT|no implementation candidate)/i.test(markdown))
  throw Error("REPORT must state that no implementation candidate exists yet");
 return markdown;
}
export function parseNativeDocument(response,name,{evaluationProvider}={}) {
 const {model}=nativeRoute(evaluationProvider);
 const choice=response?.choices?.[0];
 if(response?.model!==model||choice?.finish_reason!=="stop"||choice?.message?.tool_calls?.length||typeof choice?.message?.content!=="string") throw Error("Provider model, completion or tool boundary invalid for "+name);
 if(evaluationProvider==="kilo"&&response.usage?.cost!==0) throw Error("Missing or nonzero-cost Kilo provider receipt");
 const value=JSON.parse(choice.message.content);
 if(!value||Object.keys(value).length!==1||typeof value.markdown!=="string"||value.markdown.trim().length<100||/<!--\s*ai-org:/i.test(value.markdown)||/^\s*```/.test(value.markdown)) throw Error("Missing substantive Markdown or forbidden marker for "+name);
 if(name!=="REPORT"&&!/^#\s+\S/m.test(value.markdown)) throw Error("Missing document title for "+name);
 if(name==="ACCEPTANCE.md") validateAcceptanceDocument(value.markdown);
 if(name==="REPORT") validateReportDocument(value.markdown);
 if((value.markdown.match(/^#\s+\S/gm)||[]).length>1) throw Error("Mixed document output for "+name);
 if(value.markdown.trim().split(/\s+/).length>Math.ceil(wordLimits[name]*1.2)) throw Error("Native document exceeds word limit for "+name);
 return value.markdown;
}
function truncateUtf8(value,maxBytes) {
 let result="",bytes=0;
 for(const character of value) {
  const size=Buffer.byteLength(character);
  if(bytes+size>maxBytes) break;
  result+=character;bytes+=size;
 }
 return result;
}
export function compactPriorContext(output,{maxBytes=2600,rowBytes=700}={}) {
 const entries=Object.entries(output);
 if(!entries.length) return "No earlier sibling documents have been generated.";
 const rows=entries.map(([name,markdown])=>{
  const title=(markdown.match(/^#\s+(.+)$/m)?.[1]||name).trim().slice(0,100);
  const sections=[...markdown.matchAll(/^#{2,3}\s+(.+)$/gm)].slice(0,4).map(match=>match[1].trim().slice(0,60)).join("; ");
  const opening=markdown.split(/\n\s*\n/).map(part=>part.trim()).find(part=>part&&!part.startsWith("#"))?.replace(/\s+/g," ").slice(0,180)||"";
  return truncateUtf8(name+" | sha256="+sha(markdown)+" | title="+title+" | sections="+sections+" | opening="+opening,rowBytes);
 });
 return truncateUtf8("Sibling document index only; hashes identify exact generated outputs. This is a compact consistency aid, not evidence of execution or approval.\n"+rows.join("\n"),maxBytes);
}
export async function generateNative({packet,cap,call,record,pause,evaluationProvider,resume={},onReuse=()=>{}}) {
 const {model,maxCap}=nativeRoute(evaluationProvider);
 if(!Number.isInteger(cap)||cap<128||cap>maxCap) throw Error("Invalid free native packet completion cap");
 if(!resume||typeof resume!=="object"||Array.isArray(resume)) throw Error("Native resume must be a receipt prefix object");
 const resumeNames=Object.keys(resume);
 const expectedPrefix=parts.slice(0,resumeNames.length).map(part=>part[0]);
 if(resumeNames.length>parts.length||resumeNames.some(name=>!expectedPrefix.includes(name))) throw Error("Native resume requires a contiguous prefix of validated documents");
 const output={};
 for(const [i,[name,assignment]] of parts.entries()) {
  if(i&&!Object.hasOwn(resume,name)) await pause();
  const prior=name==="REPORT"?compactPriorContext(output,{maxBytes:900,rowBytes:260}):compactPriorContext(output);
  const documentPacket=typeof packet==="function"?packet(name):packet;
  const prompt=documentPacket+"\n\n"+name+" — "+assignment+"\n\nEarlier independently generated documents (compact index only; not full contents or evidence of execution):\n"+prior+"\n\nReturn ONLY a JSON object with exactly one property markdown, whose value is ONE complete "+name+" document. Never add another document or repeat earlier documents. Aim below "+wordLimits[name]+" words (brevity target, not a reason to omit required criteria). Ground every claim in the issue; never invent implementation details or exceptions that the issue does not allow. Define success by observable test-first red/green fixtures, not absolute claims of correctness. Finish the JSON before the completion cap. No tools.";
  const request={model,messages:[{role:"system",content:"You are Maya, AI Product Manager for the supplied bounded discovery packet. Produce only the requested JSON document. Never output HTML comments or workflow completion markers. Do not call tools or claim test or founder evidence."},{role:"user",content:prompt}],...(evaluationProvider==="kilo"?{response_format:{type:"json_schema",json_schema:{name:"one_markdown_document",strict:true,schema:{type:"object",properties:{markdown:{type:"string"}},required:["markdown"],additionalProperties:false}}},temperature:0.1,max_tokens:cap}:{response_format:{type:"json_object"},reasoning_effort:"low",max_completion_tokens:cap})};
  if(Buffer.byteLength(JSON.stringify(request))>26000) throw Error("Native packet exceeds byte bound; reconcile rather than truncate");
  const requestSha=sha(JSON.stringify(request));
  if(Object.hasOwn(resume,name)) {
   const entry=resume[name];
   if(!entry||entry.requestSha!==requestSha) throw Error("Native resume request hash mismatch for "+name);
   if(!entry.response||entry.responseHash!==sha(JSON.stringify(entry.response))) throw Error("Native resume response hash mismatch for "+name);
   output[name]=parseNativeDocument(entry.response,name,{evaluationProvider});
   onReuse(name,requestSha,entry.response);
   continue;
  }
  const response=await call(request,name);
  record(name,requestSha,response);
  output[name]=parseNativeDocument(response,name,{evaluationProvider});
 }
 return output;
}
export function persistNative({output,root,folder,slug,reportPath}) {
 const docs=parts.slice(0,3).map(x=>x[0]);
 const dir=join(root,folder,slug);mkdirSync(dir,{recursive:true});
 if(docs.some(d=>existsSync(join(dir,d)))||existsSync(reportPath)) throw Error("Prior artifacts exist; reconcile before publication");
 for(const d of [...docs,"REPORT"]) if(typeof output[d]!=="string"||!output[d].trim()) throw Error("Incomplete native output");
 for(const d of docs) writeFileSync(join(dir,d),output[d],{flag:"wx"});
 writeFileSync(reportPath,output.REPORT+"\n\n<!-- ai-org:contract-candidate "+slug+" -->\n",{flag:"wx"});
}
async function main() {
 const [task,onboarding,skill,template,repo,issue,slug,folder,branch,root,logs,capRaw]=process.argv.slice(2);
 if(repo!=="appsworld2027/parent-plus-ai-org"||issue!=="170"||slug!=="f010-quality-drift"||process.env.GITHUB_REF_NAME!=="audit/f010-pilot-20261128"||process.env.GITHUB_EVENT_NAME!=="workflow_dispatch"||!process.env.GROQ_API_KEY) throw Error("Unapproved native pilot context");
 const cap=Number(capRaw),key=process.env.GROQ_API_KEY;
 const packetSource={task:readFileSync(task,"utf8"),onboarding:readFileSync(onboarding,"utf8"),skill:readFileSync(skill,"utf8"),template:readFileSync(template,"utf8"),repo,issue,slug,folder,branch};
 const revisionBase=process.env.NATIVE_REVISION_BASE||"";
 if(revisionBase&&revisionBase!=="229d47675217a1f640ef88a41b97c28117988657") throw Error("Unapproved native revision base");
 const feedback="Prior actual draft failed content review. Correct these gaps from the authoritative issue: distinguish configured supported coverage thresholds from measured coverage; cover lowered AND removed thresholds; clear assertion weakening (changed expected values or weaker matchers) AND deletion; ordinary and delivery PRs; changed/deleted/renamed paths; unrelated config; unchanged/increased thresholds, legitimate additions and app-only changes; preserve existing no-skip/locked-suite protections. Static heuristics cannot guarantee semantic assertion strength; ambiguous refactors require independent review rather than automatic semantic claims. Use individually observable red/green fixtures and candidate-SHA-bound independent review evidence. Do not invent an override, whitelist, coverage metric, research performed, or approval. Preserve scope and no-merge/no-production gates.";
 const packet=name=>{
  const base=discoveryPacket({...packetSource,document:name});
  if(!revisionBase) return base;
  return base+"\n\nController review findings for this revision (not a founder approval):\n"+feedback+"\nCreate a fresh revision from the authoritative requirements and address every finding; do not anchor to earlier flawed phrasing. Workflow instructions and markers are not document content."+(name==="ACCEPTANCE.md"?"\nUse separate numbered observable cases, one for each named negative, positive, path/PR type, threshold and ambiguity requirement; state setup/change, expected result and evidence. Do not combine multiple negative fixtures into one red case.":"");
 };
 mkdirSync(logs,{recursive:true});
 const rows=[];
 const usage=()=>writeFileSync("/tmp/ai-org-usage.json",JSON.stringify({version:1,item:Number(issue),attempt:Number(process.env.GITHUB_RUN_ATTEMPT),at:Date.now(),rows},null,2));
 const output=await generateNative({packet,cap,
  call:async(request,name)=>{
   const response=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
   const raw=await response.text();
   if(!response.ok){writeFileSync(join(logs,"native-failure.json"),JSON.stringify({name,status:response.status,response:raw.slice(0,2500)}));throw Error("Native free provider HTTP "+response.status+" for "+name);}
   return JSON.parse(raw);
  },
  record:(name,requestSha,response)=>{
   appendFileSync(join(logs,"native-receipts.jsonl"),JSON.stringify({name,requestSha,response,receivedAt:new Date().toISOString()})+"\n");
   const u=response.usage??{};
   rows.push({engine:"github:groq",provider:"groq",role:"Maya",model:"groq/"+response.model,modelSource:"provider-response",requestedModel:"groq/"+MODEL,input:u.prompt_tokens??null,output:u.completion_tokens??null,cache:u.prompt_tokens_details?.cached_tokens??null,cost:null,usageSource:"native-groq-response",providerUsageConfirmed:!!response.usage,billingStatus:"free-plan route; provider billing unverified"});
   usage();
  },
  pause:()=>new Promise(resolve=>setTimeout(resolve,62000))
 });
 persistNative({output,root,folder,slug,reportPath:join(logs,"discovery-native-report.md")});
 writeFileSync(join(logs,"native-content-sha.json"),JSON.stringify(Object.fromEntries(Object.entries(output).map(([k,v])=>[k,sha(v)])),null,2));
 console.log("Verified four native model outputs; exact agent-authored contract files persisted.");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error("AGENT_RESULT native incomplete: "+e.message);process.exitCode=1;});
