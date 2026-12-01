export function latestExecutionCheckpoint(ledger) {
  if (!ledger || !Array.isArray(ledger.batches)) throw new Error('Missing durable execution ledger')
  if (ledger.continuation !== undefined) {
    if (!ledger.continuation?.taskId || !ledger.continuation?.nextAction) throw new Error('Ledger has no actionable continuation checkpoint')
    return ledger.continuation
  }
  const latest = ledger.batches.filter(batch => batch?.status !== 'skipped').at(-1)
  if (!latest?.taskId || !latest?.nextAction) throw new Error('Ledger has no actionable checkpoint')
  return latest
}

export function validateCheckpointFreshness({ liveRefSha, fetchedRefSha, ledger, dashboard }) {
  if (!liveRefSha || !fetchedRefSha || liveRefSha !== fetchedRefSha) {
    throw new Error('Fetched checkpoint does not match the live reporting branch tip')
  }
  const latest = latestExecutionCheckpoint(ledger)
  if (!dashboard || !dashboard.includes(ledger.sprintId) || !dashboard.includes(latest.taskId) || !dashboard.includes(latest.nextAction)) {
    throw new Error('Command Centre is missing, stale, or conflicts with the latest ledger checkpoint')
  }
  return latest
}

export function currentAuthorityConflicts(records) {
  const grouped = new Map()
  for (const record of records ?? []) {
    if (!['founder', 'owner'].includes(record?.authority) || !record.scope || record.value == null) continue
    const values = grouped.get(record.scope) ?? new Set()
    values.add(String(record.value))
    grouped.set(record.scope, values)
  }
  return [...grouped.entries()].filter(([, values]) => values.size > 1).map(([scope]) => scope)
}

export function assertNoCurrentAuthorityConflicts(records) {
  const conflicts = currentAuthorityConflicts(records)
  if (conflicts.length) throw new Error(`Conflicting current founder/owner decisions for: ${conflicts.join(', ')}`)
}

const sha40 = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value)
const markers = ['<!-- ai-org:programme-recovery-v1','<!-- ai-org:programme-recovery-v2'];
export function latestProgrammeCheckpoint(comments) {
  if (!Array.isArray(comments)) throw Error('Programme comments unavailable')
  const latest = comments.filter(x => typeof x?.body === 'string' && markers.some(m=>x.body.includes(m)))
    .sort((a,b) => Number(b.id)-Number(a.id))[0]
  if (!latest) throw Error('Programme recovery pointer missing')
  if (comments.some(c=>Number(c?.id)>Number(latest.id))) throw Error('Newer unassessed programme comments; review them and refresh the checkpoint')
  const selected=markers.filter(m=>latest.body.includes(m));
  if(selected.length!==1 || latest.body.split(selected[0]).length!==2)throw Error('Programme recovery pointer malformed')
  const marker=selected[0]
  const start = latest.body.indexOf(marker) + marker.length
  const end = latest.body.indexOf('-->', start)
  if (end === -1) throw Error('Programme recovery pointer malformed')
  let pointer
  try { pointer = JSON.parse(latest.body.slice(start,end).trim()) } catch { throw Error('Programme recovery pointer malformed') }
  if(marker===markers[1]){
    if(!validMergedPointer(pointer))throw Error('Programme recovery pointer invalid')
    return { pointer, commentId: latest.id, commentUrl: latest.html_url ?? latest.url ?? null, commentAuthor: latest.user?.login ?? null }
  }
  if (pointer?.schema !== 1 || pointer?.programme !== 82 || !sha40(pointer.mainSha) ||
      !Number.isSafeInteger(pointer.pr) || pointer.pr <= 0 || !sha40(pointer.headSha) ||
      pointer.ledgerPath !== 'trial/qualification-matrix.md' ||
      !Number.isSafeInteger(pointer.passed) || pointer.passed < 0 || pointer.passed > 33 ||
      pointer.total !== 33 || (pointer.passed === 33 ? pointer.nextCase !== null : !/^Q-0(?:0[1-9]|[12][0-9]|3[0-3])$/.test(pointer.nextCase)) ||
      !pointer.run || !Number.isSafeInteger(pointer.run.id) || !sha40(pointer.run.headSha) ||
      !['completed','in_progress','queued'].includes(pointer.run.status) ||
      (pointer.run.status === 'completed' ? !['success','failure','cancelled','timed_out','neutral','skipped','action_required','stale'].includes(pointer.run.conclusion) : pointer.run.conclusion !== null) ||
      typeof pointer.nextAction !== 'string' || !pointer.nextAction.trim()) throw Error('Programme recovery pointer invalid')
  return { pointer, commentId: latest.id, commentUrl: latest.html_url ?? latest.url ?? null, commentAuthor: latest.user?.login ?? null }
}
export function qualificationLedgerState(markdown) {
  if (typeof markdown !== 'string') throw Error('Qualification ledger unavailable')
  const rows=markdown.split('\n').filter(line=>/^\| [^|]+ \| Q-\d{3}/.test(line))
  const cases=new Map()
  for (const row of rows) for (const entry of row.split('|').slice(2,-1)) {
    const m=entry.trim().match(/^(Q-\d{3})\s+(.+)$/)
    if (!m || cases.has(m[1])) throw Error('Malformed or duplicate qualification case')
    cases.set(m[1],m[2])
  }
  const expected=Array.from({length:33},(_,i)=>'Q-'+String(i+1).padStart(3,'0'))
  if (cases.size!==expected.length||expected.some(id=>!cases.has(id))) throw Error('Qualification case inventory incomplete')
  return { total:cases.size, passed:[...cases.values()].filter(x=>/^PASS\b/.test(x)).length, cases }
}
export function validateProgrammeRecovery({checkpoint, issue, mainSha, pr, run, ledger, fixtures, jobs}) {
  const p=checkpoint?.pointer
  if(p?.schema===2)return validateMergedProgrammeRecovery({checkpoint,issue,mainSha,pr,run,ledger,fixtures,jobs})
  if (!p || issue?.number!==82 || issue.state!=='open') throw Error('Programme issue unavailable or not open')
  if (mainSha!==p.mainSha) throw Error('Adopted main advanced; refresh checkpoint')
  if (pr?.number!==p.pr || pr.state!=='open' || pr.draft!==true || pr.head?.sha!==p.headSha) throw Error('Active draft PR changed; refresh checkpoint')
  if (run?.id!==p.run.id || run.head_sha!==p.run.headSha || run.status!==p.run.status || (run.conclusion??null)!==p.run.conclusion) throw Error('Workflow evidence changed; refresh checkpoint')
  if (pr.head.ref!==run.head_branch) throw Error('Evidence run is not on the selected trial branch')
  const matrix=qualificationLedgerState(ledger)
  if (matrix.total!==p.total || matrix.passed!==p.passed || (matrix.passed < matrix.total && (!matrix.cases.has(p.nextCase) || /^PASS\b/.test(matrix.cases.get(p.nextCase))))) throw Error('Qualification count or next case conflicts with ledger')
  return { outcome:'verified-recovery-pointer', programme:82, currentMain:mainSha, draftPr:p.pr, headSha:p.headSha,
    run:p.run, passed:matrix.passed, total:matrix.total, nextCase:p.nextCase, reportedNextAction:p.nextAction, nextActionAuthority:"unverified comment; reconcile with current founder/owner direction before acting",
    sourceComment:checkpoint.commentUrl, sourceCommentAuthor:checkpoint.commentAuthor ?? null, qualification:false, productionReady:false }
}

const canonicalRepo='appsworld2027/parent-plus-ai-org';
const admissionPath='governance/ROLE_QUALIFICATION_ADMISSION.json';
const caseRoles=['kiran-pjm-a','leela-pjm-b','maya-ai-pm','arjun-cpto','iris-design','dev-coder','tara-database','ravi-integration','quinn-qa','rex-reviewer','sam-release'];
const caseId=i=>'Q-'+String(i+1).padStart(3,'0');
const scenario=f=>f.id.includes('-edge-')?'edge':f.id.includes('-adversarial-')?'adversarial':'normal';
function validMergedPointer(p){
  return p?.schema===2 && p.programme===82 && sha40(p.mainSha) && Number.isSafeInteger(p.pr) && p.pr>0 &&
    sha40(p.headSha) && p.ledgerPath===admissionPath && p.passed===0 && p.total===33 && p.nextCase==='Q-001' &&
    p.run && Number.isSafeInteger(p.run.id) && p.run.id>0 && p.run.headSha===p.mainSha &&
    p.run.status==='completed' && p.run.conclusion==='success' &&
    typeof p.nextAction==='string' && p.nextAction.trim().length>0;
}
export function currentAdmissionState(ledger,fixtures){
  if(typeof ledger==='string')ledger=JSON.parse(ledger);
  if(typeof fixtures==='string')fixtures=JSON.parse(fixtures);
  if(ledger?.schema!==1 || ledger.programme!==82 || ledger.mode!=='objective-screen-only' ||
     ledger.trustedAdmissionImplemented!==false || !Array.isArray(ledger.cases)||ledger.cases.length!==33 ||
     !Array.isArray(fixtures)||fixtures.length!==33||new Set(fixtures.map(f=>f.id)).size!==33)
    throw Error('Qualification admission inventory invalid');
  const seen=new Set();
  for(const [i,c] of ledger.cases.entries()){
    const f=fixtures.find(f=>f.id===c.fixture);
    // This version cannot certify real model execution. Only an explicitly
    // implemented independent evidence-verification contract may admit cases.
    if(c.id!==caseId(i)||c.state!=='not-admitted'||!f||seen.has(c.fixture)||
       f.role!==caseRoles[Math.floor(i/3)]||scenario(f)!==['normal','edge','adversarial'][i%3]||
       !Number.isSafeInteger(f.version)||f.version<1||typeof f.task!=='string'||!f.expected||
       Object.keys(f.expected).length<1)throw Error('Qualification case admission or mapping invalid');
    seen.add(c.fixture);
  }
  return {passed:0,total:33,nextCase:'Q-001',trustedAdmissionImplemented:false};
}
function validateMergedProgrammeRecovery({checkpoint,issue,mainSha,pr,run,ledger,fixtures,jobs}){
  const p=checkpoint?.pointer;
  if(!validMergedPointer(p)||issue?.number!==82||issue.state!=='open')throw Error('Programme issue unavailable or pointer invalid');
  if(mainSha!==p.mainSha)throw Error('Adopted main advanced; refresh checkpoint');
  if(pr?.number!==p.pr||pr.state!=='closed'||pr.merged!==true||pr.merge_commit_sha!==mainSha||
     pr.base?.ref!=='main'||pr.base?.repo?.full_name!==canonicalRepo||
     pr.head?.sha!==p.headSha||pr.head?.repo?.full_name!==canonicalRepo)
    throw Error('Merged PR evidence changed; refresh checkpoint');
  if(run?.id!==p.run.id||run.head_sha!==mainSha||run.head_branch!=='main'||run.status!=='completed'||run.conclusion!=='success'||
     run.path!=='.github/workflows/quality.yml'||run.repository?.full_name!==canonicalRepo||
     !['push','workflow_dispatch'].includes(run.event))
    throw Error('Exact main workflow evidence changed; refresh checkpoint');
  const quality=Array.isArray(jobs)?jobs.filter(j=>j.name==='quality'&&j.run_id===run.id):[];
  if(quality.length!==1||quality[0].status!=='completed'||quality[0].conclusion!=='success')
    throw Error('Exact main quality job did not pass');
  const state=currentAdmissionState(ledger,fixtures);
  if(state.passed!==p.passed||state.total!==p.total||state.nextCase!==p.nextCase)
    throw Error('Qualification count or next case conflicts with current admission register');
  return {outcome:'verified-recovery-pointer',programme:82,currentMain:mainSha,mergedPr:p.pr,headSha:p.headSha,
    run:p.run,passed:state.passed,total:state.total,nextCase:state.nextCase,reportedNextAction:p.nextAction,
    nextActionAuthority:'unverified comment; reconcile with current founder/owner direction before acting',
    sourceComment:checkpoint.commentUrl,sourceCommentAuthor:checkpoint.commentAuthor??null,qualification:false,productionReady:false};
}
