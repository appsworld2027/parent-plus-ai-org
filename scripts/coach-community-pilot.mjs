import { chmodSync, mkdirSync, readFileSync, writeFileSync, realpathSync } from 'node:fs';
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
const verifyOnly=env.COACH_COMMUNITY_VERIFY_ONLY==='true';
const reviewOnly=verifyOnly || env.COACH_COMMUNITY_RESUME_REVIEW==='true';
const docs = ['PRD.md','USER_JOURNEYS.md','ACCEPTANCE.md','QA_SCENARIOS.md','DECISIONS.md'];
const helper = join(env.RUNNER_TEMP,'coach-community-bounded-tool.mjs');
const lockedTests = join(env.RUNNER_TEMP,'coach-community-acceptance.mjs');
for (const [src,dst] of [['scripts/course-pilot/bounded-tool.mjs',helper],['trial/coach-community/acceptance.mjs',lockedTests]]) {
  writeFileSync(dst,readFileSync(join(root,src)),{mode:0o444,flag:'wx'});
}
const execute = boundedWorker({image,workspace,helper});
let transport;
let phase = 'free-model qualification';

async function session(role,stage,model,task,read) {
  const {prompt,receipt} = prepareStageMethod({stage,role});
  const result = await runDirectSession({
    model,prompt:prompt+'\n'+task,policy:{root:'/task',read,write:[]},execute,
    transport,
    allowWrite:false,maxRounds:4,completionLimit:3500,tokenBudget:24000,maxToolCallsPerRound:1
  });
  const readPaths = [...new Set(result.toolEvents.filter(event => event.ok && event.tool === 'Read').map(event => event.path))];
  if (!read.every(path=>readPaths.includes(path))) throw Error('Required artifact was not read');
  record.stages.push({role,stage,model,tokens:result.totalTokens,readPaths,writes:result.writeCount,method:receipt});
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

async function qualify(modelIds) {
  phase = 'free-model qualification';
  const smoke = await runProviderSmoke({provider:'kilo',modelIds,sourceSha:env.GITHUB_SHA});
  put('PROVIDER_SMOKE.json',smoke);
  if(!smoke.allPassed || smoke.results.length!==modelIds.length) {
    const limited=smoke.results.find(result=>result.httpStatus===429);
    if(limited) throw Object.assign(Error('Free-model qualification was rate-limited'),{
      code:'PROVIDER_RATE_LIMITED',status:429,details:{retryAfterSeconds:limited.retryAfterSeconds}
    });
    throw Error('Every selected exact zero-price model probe must pass');
  }
  const native = createNativeKiloTransport({qualifiedModels:modelIds});
  transport = body => {
    if(++record.requests>25) throw Error('Pilot request budget exhausted');
    return native(body);
  };

}
try {
  if (!reviewOnly) await qualify([builder,reviewer]);
  phase = 'Maya discovery';
  const documentTasks = {
    'PRD.md':'Describe the problem, users, outcomes, alternatives, scoped MVP, non-goals, privacy, moderation, and production readiness gaps.',
    'USER_JOURNEYS.md':'Describe coach onboarding, posting, replying, reporting, moderation, and denied or hidden-content journeys.',
    'ACCEPTANCE.md':'Give testable positive and negative acceptance criteria. Keep the locked interface and fixture restrictions in BRIEF.md.',
    'QA_SCENARIOS.md':'Provide a table of scenario IDs, scenario setup, steps, expected outcomes and status Not Run.',
    'DECISIONS.md':'Record design assumptions, decisions, tradeoffs, and open decisions requiring evidence.'
  };
  record.availableDocuments={};
  if (env.COACH_COMMUNITY_RESUME === 'true') {
    phase = 'verify Maya checkpoint';
    const checkpoint = join(env.RUNNER_TEMP,'coach-community-discovery');
    const receipt = JSON.parse(readFileSync(join(checkpoint,'PILOT_EVIDENCE.json'),'utf8'));
    if (receipt.ideaId !== record.ideaId || receipt.source?.commit !== expected.commit ||
        receipt.source?.branch !== expected.branch || receipt.source?.repository !== expected.repository ||
        receipt.aiOrgCommit !== 'b9512721a4d37b4fbfc902bf38f7906ddf6a2030' || receipt.failure?.phase !== 'builder' ||
        receipt.stages?.length !== docs.length || !receipt.stages.every(stage=>stage.role==='maya-ai-pm' && stage.model===builder)) {
      throw Error('Wrong Maya discovery checkpoint');
    }
    for (const path of docs) {
      const body=readFileSync(join(checkpoint,path),'utf8');
      if(digest(body)!==receipt.availableDocuments?.[path]) throw Error('Discovery file digest mismatch');
      put(path,body);
      record.availableDocuments[path]=digest(body);
    }
    record.discoveryCheckpoint={run:46796617953,stages:receipt.stages};
  } else {
    for (const path of docs) {
      phase = 'Maya discovery: '+path;
      const body = (await session('maya-ai-pm','ai:discovery',builder,
        'Use Read on BRIEF.md. Then return the complete Markdown document '+path+' in your final message, without a wrapping code fence. '+documentTasks[path]+' Use fictional examples and clearly distinguish proposal from evidence.',
        [brief])).trim();
      if(body.length<100) throw Error('Discovery document was too short');
      put(path,body+'\n');
      record.availableDocuments[path]=digest(body+'\n');
    }
  }
  phase = 'locked acceptance red';
  const red=acceptance();
  put('ACCEPTANCE_RED.log',red.log);
  if(red.exitCode!==1 || !red.log.includes('ERR_MODULE_NOT_FOUND') || !red.log.includes('/candidate/community.mjs')) throw Error('Acceptance did not fail for missing implementation');

  let code;
  if (reviewOnly) {
    phase = 'verify tested candidate checkpoint';
    const checkpoint=join(env.RUNNER_TEMP,'coach-community-tested');
    const receipt=JSON.parse(readFileSync(join(checkpoint,'PILOT_EVIDENCE.json'),'utf8'));
    const artifact=readFileSync(join(checkpoint,'community.mjs'),'utf8');
    if(receipt.ideaId!==record.ideaId || receipt.source?.commit!==expected.commit ||
       receipt.aiOrgCommit!=='0eaec6ca40598d05876274df9344ec3c8c1dac82' ||
       receipt.failure?.phase!=='independent review' || receipt.stages?.[0]?.model!==builder ||
       digest(artifact)!=='8a9194e7fb703b09c6c49efb9809f1b36e219bdb584739c31626d82b0a771b05') {
      throw Error('Wrong tested candidate checkpoint');
    }
    code=artifact.slice(0,-1);
    record.buildCheckpoint={run:46798183039,stage:receipt.stages[0],sha256:digest(artifact)};
  } else {
    phase = 'builder';
    const method = prepareStageMethod({stage:'ai:build',role:'dev-coder'});
    const buildContext = readFileSync(join(workspace,brief),'utf8');
    const built = await transport({
      model:builder,temperature:0,max_completion_tokens:3500,reasoning:{max_tokens:256},
      messages:[
        {role:'system',content:method.prompt},
        {role:'user',content:buildContext+'\nThe locked acceptance is red because the module does not exist. Return the complete JavaScript ES module in a single fenced javascript block. Implement only the exact API in the brief. No I/O or dependencies.'}
      ]
    });
    const choice=built.body.choices[0];
    const implementation=choice?.message?.content;
    if(choice?.finish_reason!=='stop' || typeof implementation!=='string' || !implementation.trim() ||
       choice.message.tool_calls?.length || built.body.usage.total_tokens>12000) {
      record.builderResponse={finishReason:choice?.finish_reason??null,contentPresent:typeof implementation==='string'&&!!implementation.trim(),tokens:built.body.usage.total_tokens};
      throw Error('Builder response did not satisfy the artifact contract');
    }
    record.stages.push({role:'dev-coder',stage:'ai:build',model:builder,tokens:built.body.usage.total_tokens,
      controllerContextSha256:digest(buildContext),method:method.receipt});
    code = implementation.trim().match(/```(?:javascript|js|mjs)?\s*\n([\s\S]+?)\n```/i)?.[1];
    if(!code?.trim()) throw Error('Builder did not return a complete JavaScript module');
  }
  writeFileSync(join(workspace,'community.mjs'),code+'\n',{mode:0o444,flag:'wx'});
  put('community.mjs',code+'\n');
  const candidateHash=digest(readFileSync(join(workspace,'community.mjs')));
  phase = 'locked acceptance green';
  const green=acceptance();
  put('ACCEPTANCE_GREEN.log',green.log);
  if(green.exitCode!==0 || !/^# pass 3$/m.test(green.log)) throw Error('Locked acceptance failed');
  if (verifyOnly) {
    record.status='CHECKPOINT_VERIFIED';
  } else {
    if (reviewOnly) await qualify([reviewer]);
    const reviewPacket = 'REVIEW_PACKET.md';
    writeFileSync(join(workspace,reviewPacket),readFileSync(join(workspace,brief),'utf8')+'\n\n'+
      'Three locked synthetic acceptance checks passed. Candidate SHA256: '+candidateHash+'\n\n'+code,{mode:0o444});
    phase = 'independent review';
    const review = await session('rex-reviewer','ai:review',reviewer,
      'Read REVIEW_PACKET.md once before issuing a verdict. Check private access, moderation, state leakage, authorization and test limits. End with exactly one verdict line: VERDICT: APPROVE or VERDICT: HOLD. Review only the synthetic scope.',
      [reviewPacket]);
    put('INDEPENDENT_REVIEW.md',review);
    const reviewStage = record.stages.at(-1);
    if(!reviewStage.readPaths.includes(reviewPacket) || !/^VERDICT: APPROVE\s*$/m.test(review) || /^VERDICT: HOLD\s*$/m.test(review) ||
       digest(readFileSync(join(workspace,'community.mjs')))!==candidateHash) throw Error('Independent review did not approve the unchanged candidate');
    record.status='PASS';
  }
} catch(error) {
  record.failure={phase,code:typeof error?.code==='string'?error.code:'PILOT_STAGE_FAILED',httpStatus:error?.status??error?.details?.httpStatus??null};
  for (const key of ['finishReason','toolCallCount','maxToolCallsPerRound','roundLimitReached','sessionTokens','tokenBudget','round','retryAfterSeconds']) {
    if (error?.details?.[key] !== undefined) record.failure[key]=error.details[key];
  }
  process.exitCode=1;
} finally {
  put('PILOT_EVIDENCE.json',record);
  console.log(JSON.stringify({status:record.status,phase,requests:record.requests,stages:record.stages.map(({role,model})=>({role,model})),failure:record.failure}));
}
