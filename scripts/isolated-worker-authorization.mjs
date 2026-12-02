// Trusted controller authorization for the **offline synthetic** stage only.
// This is not a GitHub assignment, reviewer identity, or authorization to make remote writes.
const hex=(n,x)=>typeof x==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(x);
const positive=x=>typeof x==='string'&&/^[1-9][0-9]{0,19}$/.test(x);
const keys=['schema','mode','issueNumber','assignmentRevision','claimId','runId','attempt','sourceSha','baseSha','path','baselineSha256'];
export function parseSyntheticAuthorization(raw){
  if(typeof raw!=='string'||Buffer.byteLength(raw)>4096)throw Error('Synthetic controller authorization is missing or oversized');
  const a=JSON.parse(raw);
  if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).sort().join(',')!==keys.slice().sort().join(',')||
    a.schema!=='isolated-controller-authorization/v1'||a.mode!=='deterministic-no-provider'||
    !positive(a.issueNumber)||!hex(64,a.assignmentRevision)||!positive(a.claimId)||!positive(a.runId)||!positive(a.attempt)||
    !hex(40,a.sourceSha)||!hex(40,a.baseSha)||a.path!=='answer.json'||!hex(64,a.baselineSha256))
    throw Error('Synthetic controller authorization invalid');
  // Canonical serialization excludes duplicate keys, alternate formatting and ambiguous records.
  if(JSON.stringify(Object.fromEntries(keys.map(k=>[k,a[k]])))!==raw)throw Error('Synthetic controller authorization is noncanonical');
  return a;
}
