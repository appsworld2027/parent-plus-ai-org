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
  writeFileSync(join(dir,'org/projects.json'),JSON.stringify({projects:[{repo:'example/project',name:'Synthetic project'}]}));
  for(const f of ['ROLE_QUALIFICATION_ADMISSION.json','ROLE_QUALIFICATION_FIXTURES.json'])
    copyFileSync(join(here,'governance',f),join(dir,'governance',f));
  if(corruptLedger)writeFileSync(join(dir,'governance/ROLE_QUALIFICATION_ADMISSION.json'),'{}');
  const mock=`
    const scenario = ${JSON.stringify(scenario)};
    const issue = n => ({number:n,labels:[],title:'Synthetic '+n,html_url:'https://github.com/example/project/issues/'+n,updated_at:'2026-12-01T00:00:00Z'});
    globalThis.fetch=async input=>{
      const u=new URL(input),p=u.pathname;
      if(u.hostname!=='api.github.com')throw Error('Unexpected network');
      if(p.endsWith('/issues')){
        if(scenario==='partial'&&p.includes('/example/project/'))return {ok:false,status:403};
        if(['pagination','partial-late'].includes(scenario)&&p.includes('/example/project/')){
          if(u.searchParams.get('page')==='1')return {ok:true,json:async()=>Array.from({length:100},(_,i)=>i===0&&scenario==='partial-late'?{...issue(1),labels:[{name:'ai:founder-test'}],title:'Known founder test'}:issue(i+1))};
          if(scenario==='partial-late')return {ok:false,status:403};
          if(u.searchParams.get('page')==='2')return {ok:true,json:async()=>[{...issue(101),labels:[{name:'ai:founder-decision'}],title:'Founder decision on second page'}]};
          throw Error('Unexpected pagination');
        }
        if(scenario==='stages'&&p.includes('/example/project/'))return {ok:true,json:async()=>['tests','tests-review','tests-signoff','contract','delivery','release'].map((stage,i)=>({...issue(i+1),labels:[{name:'ai:'+stage},{name:'engine:free'}],title:'Stage '+stage}))};
        return {ok:true,json:async()=>[]};
      }
      if(p.endsWith('/actions/runs')){
        if(scenario==='runs-unavailable')return {ok:false,status:403};
        return {ok:true,json:async()=>({workflow_runs:[{name:'Synthetic queued run',status:'queued',head_branch:'main',head_sha:'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',updated_at:scenario==='bad-run-date'?null:'2026-12-01T00:00:00Z',html_url:'https://github.com/example/project/actions/runs/1'}]})};
      }
      throw Error('Unexpected endpoint');
    };
    await import(${JSON.stringify('file://'+script)});
  `;
  execFileSync(process.execPath,['--input-type=module','-e',mock],{cwd:dir,env:{...process.env,AI_ORG_REPO:'example/organization',GH_TOKEN:'',GITHUB_TOKEN:''},stdio:'pipe'});
  return readFileSync(join(dir,'site/index.html'),'utf8');
}
test('founder dashboard distinguishes complete zero decisions and unqualified launch',t=>{
  const html=run(t,'complete');
  assert.match(html,/Needs you \(0\)/);
  assert.match(html,/Nothing needs you right now/);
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
  assert.doesNotMatch(html,/Nothing needs you right now/);
  assert.match(html,/No observed items; coverage incomplete/);
  assert.match(html,/Maya · 0\+ observed/);
});
test('later open-item pages are included',t=>{
  const html=run(t,'pagination');
  assert.match(html,/Needs you \(1\)/);
  assert.match(html,/Founder decision on second page/);
});
test('missing automation evidence does not erase accessible founder work',t=>{
  const html=run(t,'runs-unavailable');
  assert.match(html,/Recent runs unavailable/);
  assert.match(html,/2\/2 configured repositories complete/);
  assert.match(html,/Needs you \(0\)/);
});
test('invalid qualification evidence remains unknown, not released',t=>{
  const html=run(t,'complete',true);
  assert.match(html,/Unknown — admission register unavailable or invalid/);
  assert.match(html,/UNVERIFIED — launch requires independent integrated evidence/);
  assert.doesNotMatch(html,/0\/33 admitted/);
});

test('known founder decisions survive a later-page failure',t=>{
  const html=run(t,'partial-late');
  assert.match(html,/Needs you \(1\+ observed \(incomplete coverage\)\)/);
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
