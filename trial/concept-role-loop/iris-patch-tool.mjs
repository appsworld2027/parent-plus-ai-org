// Exact-source patch transport for the isolated synthetic Iris artifact. Does not execute HTML.
const requested={
  button:['updateSaveBtn'],load:['loadReminders'],save:['saveReminder'],
  ui:['statusMarkup','errorMarkup','updateSaveBtn'],
  behavior:['loadReminders','saveReminder'],
};
const spans={
  statusMarkup:['<div id="status"','\n'],
  errorMarkup:['<div id="title-error"','\n'],
  updateSaveBtn:['function updateSaveBtn(){','\n\nfunction renderList(){'],
  loadReminders:['async function loadReminders(){','\n\nasync function saveReminder(){'],
  saveReminder:['async function saveReminder(){','\n\nfunction startEdit(id){'],
};
export function irisPatchSections(html,part){
  if(typeof html!=='string'||!requested[part])throw Error('invalid patch part');
  return Object.fromEntries(requested[part].map(name=>{
    const [start,end]=spans[name],from=html.indexOf(start),to=html.indexOf(end,from+start.length);
    if(from<0||to<0||html.indexOf(start,from+start.length)>=0)throw Error('source section missing or ambiguous: '+name);
    return [name,html.slice(from,to)];
  }));
}
export function applyIrisPatch(html,part,value){
  const sections=irisPatchSections(html,part),keys=requested[part];
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!==[...keys].sort().join(','))throw Error('exact patch fields required');
  for(const name of keys){
    const next=value[name];
    if(typeof next!=='string'||!next.trim()||next.length>7000||next.includes('\u0000'))throw Error('invalid patch content: '+name);
    const header=name.endsWith('Markup')?new RegExp('^<div\\b[^>]*\\bid=["\\x27]'+(name==='statusMarkup'?'status':'title-error')+'["\\x27]') :
      new RegExp('^'+(name==='updateSaveBtn'?'':'async\\s+')+'function\\s+'+name+'\\s*\\(\\s*\\)\\s*\\{');
    if(!header.test(next.trimStart()))throw Error('patch boundary mismatch: '+name);
    if(!name.endsWith('Markup')&&/<\/script/i.test(next))throw Error('patch crosses script boundary');
    if(name.endsWith('Markup')&&(next.includes('\n')||!next.trimEnd().endsWith('</div>')))throw Error('patch crosses markup boundary');
    html=html.replace(sections[name],()=>next.trimEnd());
  }
  if(Buffer.byteLength(html)>24000)throw Error('patched candidate too large');
  return html;
}

// Preflight is a model-transport diagnostic, not a replacement for the locked interaction screen.
// Reject only explicit recurrent defects observed in model output and the selected patch contract.
export function rejectKnownIrisDefects(part,value){
 if(!requested[part]||!value||typeof value!=='object')throw Error('invalid scoped preflight');
 const source=Object.values(value).join('\n');
 if(/\b(?:edittingId|hideCancelBtn|hideRefreshBtn)\b/.test(source))throw Error('known undefined identifier in model patch');
 if(part==='button'&&(/\bvalidateTitle\s*\(|Update reminder/.test(source)||!source.includes('Save reminder')))throw Error('known invalid submit/accessible-name defect');
 if(part==='load'&&/if\s*\([^\n]*unavailable[^\n]*\)\s*(?:\{\s*)?return\b/.test(source))throw Error('known blocked refresh/retry defect');
 if(part==='save'&&/\b(?:loadReminders|setTimeout|retryStale)\b/.test(source))throw Error('known false confirmation or stale auto-retry defect');
 return true;
}
