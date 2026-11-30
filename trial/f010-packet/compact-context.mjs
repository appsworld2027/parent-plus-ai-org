// Pure sibling-context compaction from the historical native adapter; no provider client.
import {createHash} from "node:crypto";
const sha=s=>createHash("sha256").update(s).digest("hex");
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
