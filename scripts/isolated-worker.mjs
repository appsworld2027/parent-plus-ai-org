// Controller-side, fixed Docker launcher for a synthetic bounded worker.
// Never give Docker, GitHub, or provider credentials to either container.
import {spawnSync} from 'node:child_process';
import {isAbsolute} from 'node:path';
import {realpathSync,statSync} from 'node:fs';
export const WORKER_UID='10001:10001', REVIEW_UID='10002:10002';
const imagePattern=/^sha256:[a-f0-9]{64}$/;
const fixedPath=p=>typeof p==='string'&&isAbsolute(p)&&!p.includes(',')&&realpathSync(p)===p;
export function isolatedInvocation({image,kind,workspace,helper,scripts,governance,submission,probe=false}){
  if(!imagePattern.test(image)||!['worker','review'].includes(kind))throw Error('Exact local image ID and role required');
  const worker=kind==='worker';
  const mount=(p,dst,ro=true)=>{
    if(!fixedPath(p))throw Error('Noncanonical mount path');
    return ['--mount','type=bind,source='+p+',target='+dst+(ro?',readonly':'')];
  };
  const args=['run','--rm','--pull=never','--network=none','--read-only','--cap-drop=ALL',
    '--security-opt=no-new-privileges','--pids-limit=32','--memory=128m','--cpus=0.5',
    '--user',worker?WORKER_UID:REVIEW_UID,'--workdir','/','--entrypoint','/usr/local/bin/node',
    '--env','HOME=/nonexistent','--env','LANG=C.UTF-8','--interactive'];
  if(worker){
    if(!fixedPath(workspace)||!statSync(workspace).isDirectory())throw Error('Invalid synthetic workspace');
    args.push(...mount(workspace,'/task',false),...mount(helper,'/bounded-tool.mjs'));
  }else{
    args.push(...mount(scripts,'/judge/scripts'),...mount(governance,'/judge/governance'),...mount(submission,'/submission.json'));
  }
  args.push(image);
  if(probe)args.push('--input-type=module','-e',worker?workerProbe:reviewProbe);
  else args.push(worker?'/bounded-tool.mjs':'/judge/scripts/isolated-worker-judge.mjs');
  return args;
}
const basicProbe = String.raw`
import {readFileSync,readdirSync,existsSync,writeFileSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import assert from 'node:assert/strict';
assert.deepEqual(Object.keys(networkInterfaces()).sort(),['lo']);
assert(!Object.keys(process.env).some(k=>/TOKEN|KEY|SECRET|PASSWORD|PROXY/i.test(k)));
assert.equal(process.getuid(),UID);
assert.equal(process.getgid(),UID);
assert.match(readFileSync('/proc/self/status','utf8'),/^CapEff:\s+0+$/m);
assert.match(readFileSync('/proc/self/status','utf8'),/^NoNewPrivs:\s+1$/m);
assert(!existsSync('/var/run/docker.sock'));
assert(!existsSync('/controller-secret'));
assert(!existsSync('/github/workspace'));
assert.throws(()=>writeFileSync('/root-owned-probe','x'));
`;
const workerProbe=basicProbe.replaceAll('UID','10001')+String.raw`
assert(!existsSync('/judge'));assert(!existsSync('/submission.json'));
assert.throws(()=>writeFileSync('/bounded-tool.mjs','tamper'));
assert.deepEqual(readdirSync('/task').sort(),['answer.json','other.json']);
console.log(JSON.stringify({ok:true,role:'worker'}));
`;
const reviewProbe=basicProbe.replaceAll('UID','10002')+String.raw`
assert(!existsSync('/task'));assert(!existsSync('/bounded-tool.mjs'));
assert.throws(()=>writeFileSync('/submission.json','tamper'));
assert.throws(()=>writeFileSync('/judge/scripts/isolated-worker-judge.mjs','tamper'));
console.log(JSON.stringify({ok:true,role:'review'}));
`;
export function invokeIsolated(config,input=''){
  const args=isolatedInvocation(config);
  const r=spawnSync('/usr/bin/docker',args,{input,encoding:'utf8',timeout:25000,maxBuffer:1024*1024,cwd:'/',env:{PATH:'/usr/bin:/bin',HOME:'/nonexistent'}});
  if(r.error||r.signal||![0,1].includes(r.status))throw Error('Isolated execution failed');
  let result;try{result=JSON.parse(r.stdout)}catch{throw Error('Invalid isolated result')}
  if(r.status===0&&result?.ok===true)return result;
  if(r.status===1&&result?.ok===false&&config.kind==='worker'&&!config.probe)return result;
  throw Error('Isolated execution rejected');
}
export function workerPolicy(policy){
  // Preserve the controller's exact preloaded-read receipt across the isolation boundary.
  // The worker validates that every preloaded path is also an exact writable task target.
  return {root:'/task',read:policy.read,write:policy.write,preloadedRead:policy.preloadedRead??[]};
}
export function boundedWorker(config){
  return (policy,request)=>invokeIsolated({...config,kind:'worker'},JSON.stringify({policy:workerPolicy(policy),request}));
}
