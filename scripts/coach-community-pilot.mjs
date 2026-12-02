import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync, realpathSync, statSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runProviderSmoke } from './free-provider-smoke.mjs';
import { createNativeKiloTransport, runDirectSession } from './course-pilot/native-adapter.mjs';
import { boundedWorker } from './isolated-worker.mjs';
import { prepareStageMethod } from './stage-method.mjs';

const env = process.env;
const root = fileURLToPath(new URL('../', import.meta.url));
const workspace = join(realpathSync(env.RUNNER_TEMP), 'coach-community-candidate');
const artifacts = join(realpathSync(env.RUNNER_TEMP), 'coach-community-evidence');
const image = env.AI_ORG_ISOLATION_IMAGE;
const [builder, reviewer] = ['nvidia/nemotron-3.5-super-vl:free','baidu/ernie-5.5-flash-preview:free'];
const expected = JSON.parse(readFileSync(join(root,'governance/SYNTHETIC_PILOTS.json'),'utf8'))['coach-community'];
const source = join(realpathSync(env.RUNNER_TEMP),'coach-community-source');
const git = (...args) => execFileSync('git',['-C',source,...args],{encoding:'utf8',timeout:15000}).trim();
const digest = value => createHash('sha256').update(value).digest('hex');

if (env.GITHUB_REPOSITORY !== 'appsworld2027/parent-plus-ai-org' ||
    env.GITHUB_REF !== 'refs/heads/main' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
    env.GITHUB_ACTOR !== 'appsworld2027' || env.GITHUB_TRIGGERING_ACTOR !== 'appsworld2027' ||
    env.COACH_COMMUNITY_CONFIRM !== 'COACH COMMUNITY SYNTHETIC PILOT ONLY' ||
    !/^sha256:[a-f0-9]{64}$/.test(image || '') || git('rev-parse','HEAD') !== expected.commit ||
    git('status','--porcelain') || ['GITHUB_TOKEN','GH_TOKEN','KILO_API_KEY','OPENAI_API_KEY','ANTHROPIC_API_KEY','SUPABASE_SERVICE_ROLE_KEY'].some(key => env[key])) {
  throw new Error('Coach community pilot admission failed');
}
mkdirSync(workspace,{mode:0o777});
chmodSync(workspace,0o777);
mkdirSync(artifacts,{mode:0o700});
const put = (name,data) => writeFileSync(join(artifacts,name),typeof data === 'string' ? data : JSON.stringify(data,null,2)+'\n');
const brief = 'BRIEF.md';
writeFileSync(join(workspace,brief),readFileSync(join(root,'trial/coach-community',brief)),{mode:0o444});
const record = {ideaId:'IDEA-20261202-ce18fc98',source:expected,aiOrgCommit:env.GITHUB_SHA,scope:'synthetic community domain pilot',status:'HOLD',requests:0,stages:[]};
const docs = ['PRD.md','USER_JOURNEYS.md','ACCEPTANCE.md','QA_SCENARIOS.md','DECISIONS.md'];
const helper = join(env.RUNNER_TEMP,'coach-community-bounded-tool.mjs');
const lockedTests = join(env.RUNNER_TEMP,'coach-community-acceptance.mjs');
for (const [src,dst] of [['scripts/course-pilot/bounded-tool.mjs',helper],['trial/coach-community/acceptance.mjs',lockedTests]]) {
  writeFileSync(dst,readFileSync(join(root,src)),{mode:0o444,flag:'wx'});
}
const execute = boundedWorker({image,workspace,helper});
const placeholder = 'PILOT_PLACEHOLDER';
let transport;
let phase = 'free-model qualification';
function copyArtifact(path) {
  const filename = join(workspace,path);
  if (!statSync(filename).isFile()) throw Error('Expected artifact is missing');
  const content = readFileSync(filename);
  if (!content.toString().trim() || content.toString() === placeholder) throw Error('Expected artifact is empty');
  put(path,content.toString());
  return digest(content);
}

async function session(role,stage,model,task,read,write,maxRounds=7) {
  const {prompt,receipt} = prepareStageMethod({stage,role});
  const initialReadHashes = {};
  for (const path of write) {
    const file = join(workspace,path);
    writeFileSync(file,placeholder,{flag:'wx',mode:0o666});
    chmodSync(file,0o666);
    initialReadHashes[path] = digest(placeholder);
  }
  const instructions = write.length
    ? '\nUse Replace on each output, with old set to '+placeholder+' and these exact controller-read hashes: '+JSON.stringify(initialReadHashes)+'.'
    : '';
  const result = await runDirectSession({
    model,prompt:prompt+'\n'+task+instructions,policy:{root:'/task',read,write},execute,transport,initialReadHashes,
    allowWrite:write.length>0,maxRounds,completionLimit:4500,tokenBudget:28000,maxToolCallsPerRound:1
  });
  const artifacts = Object.fromEntries(write.map(path=>[path,copyArtifact(path)]));
  const readPaths = [...new Set(result.toolEvents.filter(event => event.ok && event.tool === 'Read').map(event => event.path))];
  record.stages.push({role,stage,model,tokens:result.totalTokens,readPaths,writes:result.writeCount,artifacts,method:receipt});
  return result.final;
}
function acceptance() {
  const result = spawnSync('/usr/bin/docker',[
    'run','--rm','--pull=never','--network=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges',
    '--pids-limit=32','--memory=128m','--cpus=0.5','--user','10001:10001',
    '--mount',`type=bind,source=${workspace},target=/candidate,readonly`,
    '--mount',`type=bind,source=${lockedTests},target=/acceptance.mjs,readonly`,
    '--entrypoint','/usr/local/bin/node',image,'--test','/acceptance.mjs'
  ],{encoding:'utf8',timeout:25000,maxBuffer:1024*1024});
  return {exitCode:result.status,log:(result.stdout||'')+'\n'+(result.stderr||'')};
}

try {
  const smoke = await runProviderSmoke({provider:'kilo',modelIds:[builder,reviewer],sourceSha:env.GITHUB_SHA});
  put('PROVIDER_SMOKE.json',smoke);
  if(!smoke.allPassed || smoke.results.length!==2) throw Error('Both exact zero-price model probes are required');
  const native = createNativeKiloTransport({qualifiedModels:[builder,reviewer]});
  transport = body => {
    if(++record.requests>25) throw Error('Pilot request budget exhausted');
    return native(body);
  };

  phase = 'Maya discovery';
  await session('maya-ai-pm','ai:discovery',builder,
    'Read BRIEF.md. Fill in each of '+docs.join(', ')+'. Keep each document under 600 words. Make requirements specific and testable, state assumptions and production gaps. Do not claim implementation. Finish after all five files exist.',
    [brief],docs,8);
  phase = 'locked acceptance red';
  const red=acceptance();
  put('ACCEPTANCE_RED.log',red.log);
  if(red.exitCode!==1 || !red.log.includes('ERR_MODULE_NOT_FOUND') || !red.log.includes('/candidate/community.mjs')) throw Error('Acceptance did not fail for missing implementation');

  phase = 'builder';
  await session('dev-coder','ai:build',builder,
    'Read BRIEF.md then fill in community.mjs implementing the locked interface. The locked test is red because the module does not exist. Use exact API names and no I/O or dependencies. Finish after creating the module.',
    [brief],['community.mjs'],5);
  const candidateHash=digest(readFileSync(join(workspace,'community.mjs')));
  phase = 'locked acceptance green';
  const green=acceptance();
  put('ACCEPTANCE_GREEN.log',green.log);
  if(green.exitCode!==0 || !/^# pass 3$/m.test(green.log)) throw Error('Locked acceptance failed');
  writeFileSync(join(workspace,'ACCEPTANCE_RESULT.txt'),'Three locked synthetic acceptance checks passed. Candidate SHA256: '+candidateHash,{mode:0o444});
  phase = 'independent review';
  const review = await session('rex-reviewer','ai:review',reviewer,
    'Read BRIEF.md, community.mjs and ACCEPTANCE_RESULT.txt before issuing a verdict. Check private access, moderation, state leakage, authorization and test limits. End with exactly one verdict line: VERDICT: APPROVE or VERDICT: HOLD. Review only the synthetic scope.',
    [brief,'community.mjs','ACCEPTANCE_RESULT.txt'],[],7);
  put('INDEPENDENT_REVIEW.md',review);
  const reviewStage = record.stages.at(-1);
  if(![brief,'community.mjs','ACCEPTANCE_RESULT.txt'].every(path => reviewStage.readPaths.includes(path)) || !/^VERDICT: APPROVE\s*$/m.test(review) || /^VERDICT: HOLD\s*$/m.test(review) ||
     digest(readFileSync(join(workspace,'community.mjs')))!==candidateHash) throw Error('Independent review did not approve the unchanged candidate');
  record.status='PASS';
} catch(error) {
  record.failure={phase,code:typeof error?.code==='string'?error.code:'PILOT_STAGE_FAILED',httpStatus:error?.status??error?.details?.httpStatus??null};
  process.exitCode=1;
} finally {
  record.availableDocuments = docs.filter(path => existsSync(join(workspace,path)) && readFileSync(join(workspace,path),'utf8').trim() && readFileSync(join(workspace,path),'utf8') !== placeholder);
  for (const path of record.availableDocuments) copyArtifact(path);
  put('PILOT_EVIDENCE.json',record);
  console.log(JSON.stringify({status:record.status,phase,requests:record.requests,stages:record.stages.map(({role,model})=>({role,model})),failure:record.failure}));
}
