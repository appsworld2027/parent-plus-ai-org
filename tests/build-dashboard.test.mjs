import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here=fileURLToPath(new URL('..',import.meta.url));
const script=fileURLToPath(new URL('../scripts/build-dashboard.mjs',import.meta.url));
function run(t, scenario, corruptLedger=false){
  const dir=mkdtempSync(join(tmpdir(),'founder-dashboard-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  mkdirSync(join(dir,'org'));mkdirSync(join(dir,'governance'));
  writeFileSync(join(dir,'org/projects.json'),JSON.stringify({projects:[{repo:'example/project',name:'Synthetic project',testUrl:'https://preview.example.test/unsafe-without-proof'}]}));
  for(const f of ['ROLE_QUALIFICATION_ADMISSION.json','ROLE_QUALIFICATION_FIXTURES.json'])
    copyFileSync(join(here,'governance',f),join(dir,'governance',f));
  if(corruptLedger)writeFileSync(join(dir,'governance/ROLE_QUALIFICATION_ADMISSION.json'),'{}');
  const mock=`
    const scenario = ${JSON.stringify(scenario)};
    const canonical = 'appsworld2027/parent-plus-ai-org';
    const main = 'a'.repeat(40), head = 'b'.repeat(40);
    const pointer = {schema:2,programme:82,mainSha:scenario==='stale-pointer'?'c'.repeat(40):main,pr:289,headSha:head,ledgerPath:'governance/ROLE_QUALIFICATION_ADMISSION.json',passed:0,total:33,nextCase:'Q-001',run:{id:5,headSha:scenario==='stale-pointer'?'c'.repeat(40):main,status:'completed',conclusion:'success'},nextAction:'Continue controlled qualification'};
    const marker = '<!-- ai-org:programme-recovery-v2\\n'+JSON.stringify(pointer)+'\\n-->';
    let reads = 0;
    const ok = data => ({ok:true,json:async()=>data});
    const issue = n => ({number:n,labels:[],title:'Synthetic '+n,html_url:'https://github.com/example/project/issues/'+n,updated_at:'2026-12-01T00:00:00Z'});
    globalThis.fetch=async input=>{
      const u=new URL(input),p=u.pathname;
      if(u.hostname!=='api.github.com')throw Error('Unexpected network');
      if(p === '/repos/'+canonical+'/branches/main')return ok({commit:{sha:main}});
      if(p === '/repos/'+canonical+'/issues/82')return ok({number:82,state:'open',comments:scenario==='newer-comment'?2:scenario==='changing-count'&&++reads>1?2:1,updated_at:'2026-12-01T00:00:00Z'});
      if(p === '/repos/'+canonical+'/issues/82/comments'){
        if(scenario==='comments-unavailable')return {ok:false,status:403};
        const entries=[{id:7,body:marker,user:{login:'appsworld2027'}}];
        if(scenario==='newer-comment')entries.push({id:8,body:'New evidence not reconciled'});
        return ok(entries);
      }
      if(p === '/repos/'+canonical+'/pulls/289')return ok({number:289,state:'closed',merged:true,merge_commit_sha:main,head:{sha:head,repo:{full_name:canonical}},base:{ref:'main',repo:{full_name:canonical}}});
      if(p === '/repos/'+canonical+'/actions/runs/5')return ok({id:5,name:'Organization quality',head_sha:main,head_branch:'main',status:'completed',conclusion:'success',event:'push',repository:{full_name:canonical},path:'.github/workflows/quality.yml'});
      if(p === '/repos/'+canonical+'/actions/runs/5/jobs')return ok({jobs:[{run_id:5,name:'quality',status:'completed',conclusion:scenario==='quality-failed'?'failure':'success'}]});
      if(p.endsWith('/issues')){
        if(scenario==='partial'&&p.includes('/example/project/'))return {ok:false,status:403};
        if(['pagination','partial-late'].includes(scenario)&&p.includes('/example/project/')){
          if(u.searchParams.get('page')==='1')return {ok:true,json:async()=>Array.from({length:100},(_,i)=>i===0&&scenario==='partial-late'?{...issue(1),labels:[{name:'ai:founder-test'}],title:'Known founder test'}:issue(i+1))};
          if(scenario==='partial-late')return {ok:false,status:403};
          if(u.searchParams.get('page')==='2')return {ok:true,json:async()=>[{...issue(101),labels:[{name:'ai:founder-decision'}],title:'Founder decision on second page'}]};
          throw Error('Unexpected pagination');
        }
        if(scenario==='conflict'&&p.includes('/example/project/'))return ok([{...issue(1),labels:[{name:'ai:founder-test'},{name:'ai:blocked'}],title:'Conflicted test'}]);
        if(scenario==='malformed-label'&&p.includes('/example/project/'))return ok([{...issue(1),labels:null}, {...issue(2),labels:[{name:'ai:founder-decision'}],title:'Known decision after malformed item'}]);
        if(['unsafe-link','malformed-run'].includes(scenario)&&p.includes('/example/project/'))return ok([{...issue(1),labels:[{name:'ai:founder-test'}],html_url:'javascript:pretendReady()',title:'Unverified test signal'}]);
        if(scenario==='stages'&&p.includes('/example/project/'))return {ok:true,json:async()=>['tests','tests-review','tests-signoff','contract','delivery','release'].map((stage,i)=>({...issue(i+1),labels:[{name:'ai:'+stage},{name:'engine:free'}],title:'Stage '+stage}))};
        return {ok:true,json:async()=>[]};
      }
      if(p.endsWith('/actions/runs')){
        if(scenario==='runs-unavailable')return {ok:false,status:403};
        if(scenario==='malformed-run')return ok({workflow_runs:[null,{id:16,name:'Malformed revision fixture',status:'completed',conclusion:'success',head_branch:'main',head_sha:{},updated_at:'2026-12-01T00:00:00Z'},{id:17,name:'Known healthy run',status:'completed',conclusion:'success',head_branch:'main',head_sha:main,updated_at:'2026-12-01T00:00:00Z'}]});
        return {ok:true,json:async()=>({workflow_runs:[{id:12,name:'Synthetic queued run',status:'queued',head_branch:'main',head_sha:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',updated_at:scenario==='bad-run-date'?null:'2026-12-01T00:00:00Z',html_url:'https://github.com/example/project/actions/runs/1'}]})};
      }
      throw Error('Unexpected endpoint');
    };
    await import(${JSON.stringify('file://'+script)});
  `;
  execFileSync(process.execPath,['--input-type=module','-e',mock],{cwd:dir,env:{...process.env,AI_ORG_REPO:'appsworld2027/parent-plus-ai-org',GITHUB_SHA:scenario==='stale-checkout'?'f'.repeat(40):'a'.repeat(40),GH_TOKEN:'',GITHUB_TOKEN:''},stdio:'pipe'});
  return readFileSync(join(dir,'site/index.html'),'utf8');
}
test('founder dashboard distinguishes complete zero decisions and unqualified launch',t=>{
  const html=run(t,'complete');
  assert.match(html,/Reported founder attention labels \(0\)/);
  assert.match(html,/No unambiguous founder attention labels observed/);
  assert.match(html,/0\/33 admitted in validated register/);
  assert.match(html,/NO-GO/);
  assert.match(html,/2\/2 configured repositories complete/);
  assert.match(html,/queued/);
  assert.match(html,/main · aaaaaaaaaaaa/);
  assert.doesNotMatch(html,/refreshes every 5 min/);
});
test('partial GitHub visibility never reports no founder decisions',t=>{
  const html=run(t,'partial');
  assert.match(html,/0\+ observed \(incomplete coverage\)/);
  assert.match(html,/complete founder decision count is unknown/);
  assert.match(html,/1\/2 configured repositories complete/);
  assert.doesNotMatch(html,/No unambiguous founder attention labels observed/);
  assert.match(html,/No observed items; coverage incomplete/);
  assert.match(html,/Maya · 0\+ observed/);
});
test('later open-item pages are included',t=>{
  const html=run(t,'pagination');
  assert.match(html,/Reported founder attention labels \(1\)/);
  assert.match(html,/Founder decision on second page/);
});
test('missing automation evidence does not erase accessible founder work',t=>{
  const html=run(t,'runs-unavailable');
  assert.match(html,/Recent runs unavailable/);
  assert.match(html,/2\/2 configured repositories complete/);
  assert.match(html,/Reported founder attention labels \(0\)/);
});
test('invalid qualification evidence remains unknown, not released',t=>{
  const html=run(t,'complete',true);
  assert.match(html,/Unknown — admission register unavailable or invalid/);
  assert.match(html,/UNVERIFIED — launch requires independent integrated evidence/);
  assert.doesNotMatch(html,/0\/33 admitted/);
});

test('known founder decisions survive a later-page failure',t=>{
  const html=run(t,'partial-late');
  assert.match(html,/Reported founder attention labels \(1\+ observed \(incomplete coverage\)\)/);
  assert.match(html,/Known founder test/);
});
test('all active contract and acceptance stages are displayed and a label is not proof of eligibility',t=>{
  const html=run(t,'stages');
  for(const stage of ['tests','tests-review','tests-signoff','contract','delivery','release'])
    assert.ok(html.includes('Stage '+stage));
  assert.match(html,/Free route label \(unverified\)/);
});
test('malformed run timestamps do not crash the report',t=>{
  const html=run(t,'bad-run-date');
  assert.match(html,/unknown time/);
});


test('verified exact-main continuity is linked; preview and cost remain unverified',t=>{
  const html=run(t,'complete');
  assert.match(html,/Verified current-main continuity \(not release approval\)/);
  assert.match(html,/quality run #5/);
  assert.match(html,/checkpoint #7/);
  assert.match(html,/Reported next action \(not authority\): Continue controlled qualification/);
  assert.match(html,/preview configured, deployment\/SHA\/access\/smoke not verified/);
  assert.doesNotMatch(html,/href="https:\/\/preview\.example\.test/);
  assert.match(html,/actual billing: unavailable/);
  assert.match(html,/no zero-spend claim is made/);
  assert.match(html,/not independently verified by this artifact/);
});
for(const scenario of ['stale-checkout','stale-pointer','newer-comment','comments-unavailable','quality-failed','changing-count'])test(`${scenario}: recovery not promoted`,t=>{
  const html=run(t,scenario);
  assert.match(html,/HOLD/);
  assert.doesNotMatch(html,/Verified current-main continuity/);
  assert.doesNotMatch(html,/Reported next action \(not authority\):/);
});
test('conflicting stage labels are a separate exception and never founder-ready',t=>{
  const html=run(t,'conflict');
  assert.match(html,/Reported founder attention labels \(0\)/);
  assert.match(html,/Stage conflicts to reconcile \(1\)/);
  assert.match(html,/Conflicted test/);
  assert.match(html,/ai:founder-test, ai:blocked/);
  assert.doesNotMatch(html,/Ready for you to test/);
});
test('malformed labels mark partial inventory without losing known decisions',t=>{
  const html=run(t,'malformed-label');
  assert.match(html,/Reported founder attention labels \(1\+ observed \(incomplete coverage\)\)/);
  assert.match(html,/Known decision after malformed item/);
  assert.match(html,/invalid title or labels; inventory incomplete/);
});
test('GitHub item link is reconstructed, not taken from potentially unsafe href',t=>{
  const html=run(t,'unsafe-link');
  assert.match(html,/https:\/\/github\.com\/example\/project\/issues\/1/);
  assert.doesNotMatch(html,/javascript:/);
  assert.match(html,/Reported founder attention labels \(1\)/);
  assert.doesNotMatch(html,/Ready for you to test/);
});

test('legacy local agent dashboard cannot promote a declared running role to actual activity',t=>{
  const dir=mkdtempSync(join(tmpdir(),'agent-dashboard-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const agentDashboard=fileURLToPath(new URL('../scripts/agent-dashboard.mjs',import.meta.url));
  writeFileSync(join(dir,'status.json'),JSON.stringify({generatedAt:'2026-01-01T00:00:00Z',agents:[{role:'Dev',status:'running',task:'task 1',evidence:'unverified'}]}));
  execFileSync(process.execPath,[agentDashboard,'status.json','out.html'],{cwd:dir});
  const html=readFileSync(join(dir,'out.html'),'utf8');
  assert.match(html,/Reported: running/);
  assert.match(html,/no live worker activity is independently verified/);
  assert.match(html,/Source timestamp: 2026-01-01/);
  assert.doesNotMatch(html,/class="running"/);
  execFileSync(process.execPath,[agentDashboard,'absent.json','none.html'],{cwd:dir});
  const degraded=readFileSync(join(dir,'none.html'),'utf8');
  assert.match(degraded,/source missing or invalid/);
  assert.match(degraded,/actual worker state unknown/);
  assert.match(degraded,/Source timestamp: Unavailable/);
});

test('malformed run rows degrade coverage without erasing known founder work or successful run metadata',t=>{
  const html=run(t,'malformed-run');
  assert.match(html,/Reported founder attention labels \(1\)/);
  assert.match(html,/Unverified test signal/);
  assert.match(html,/2 invalid or incomplete recent run row\(s\); observations partial/);
  assert.match(html,/Malformed revision fixture/);
  assert.match(html,/main · unknown/);
  assert.match(html,/Known healthy run/);
});
