// Original evaluator-only HTTP fixture; test loopback transport, not production UI behavior.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';
const executable=fileURLToPath(new URL('./course-test-control-server.mjs',import.meta.url));
const modes=['clean','missing-entry','invalid-title','drop-objective','overwrite-history','dirty-bypass','network-leak','flag-off','flag-off-leak','pilot-mislabel','invalid-persist','duplicate-history','dirty-copy','lost-fields-on-keep'];
async function freePort(){
 const server=createServer();server.listen(0,'127.0.0.1');await once(server,'listening');
 const port=server.address().port;await new Promise((res,rej)=>server.close(e=>e?rej(e):res()));return port;
}
async function fixture(mode){
 const port=await freePort();
 const child=spawn(process.execPath,[executable],{env:{PORT:String(port),MUTANT:mode},stdio:['ignore','pipe','pipe']});
 const closed=once(child,'close');
 try{
  await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('fixture did not start')),5000);
   const finish=(e)=>{clearTimeout(timeout);e?reject(e):resolve()};
   let output='';child.stdout.on('data',b=>{output+=b;if(output.includes('synthetic Course evaluator ready '+mode))finish()});
   child.once('error',finish);child.once('exit',code=>finish(Error('fixture exited '+code)));
  });
  const base='http://127.0.0.1:'+port;
  const r=await fetch(base,{signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);
  const html=await r.text();assert.match(html,/Course QA control/);
  const program=html.match(/<script>([\s\S]+)<\/script>/)?.[1];assert.ok(program);
  assert.ok(program.includes('const mutant='+JSON.stringify(mode)));new Script(program);
  if(mode==='network-leak'){const leak=await fetch(base+'/course-leak',{signal:AbortSignal.timeout(5000)});assert.equal(await leak.text(),'synthetic negative control')}
 }finally{child.kill();await closed}
}
test('exact Course synthetic fixture serves parseable clean and thirteen mutant documents over loopback only',async()=>{
 for(const mode of modes)await fixture(mode);
});
test('unknown mutant fails closed before listening',()=>{
 const r=spawnSync(process.execPath,[executable],{env:{MUTANT:'unknown',PORT:'0'},encoding:'utf8',timeout:5000});
 assert.equal(r.status,1,r.stderr);assert.match(r.stderr,/unknown mutant/);
});
