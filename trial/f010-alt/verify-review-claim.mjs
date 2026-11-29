import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const source='source/tests/contract-lock.test.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const code=readFileSync('source/scripts/contract-lock.mjs','utf8');
const tests=readFileSync(source,'utf8');
if(sha(code)!=='1cee3527f7ec398505f5d2f5c0bffed4e1151bee911b954cdcdabde89acb05d9'||sha(tests)!=='7ae3e3b15deed8afc8bbb165f3f98fc436179a883a74136a72b923420146db17')throw Error('wrong exact witness source');
const extra=`
// Ephemeral independent reviewer-claim witness; no committed tests altered.
for (const delivery of [false,true]) {
  test("F010 review claim: full package.json deletion "+(delivery?"delivery":"ordinary"),t=>{
    driftProbe(t,{delivery,mutate:({del})=>del("package.json"),ok:false,diagnostic:"package.json"});
  });
  test("F010 review claim: focused test in "+(delivery?"delivery":"ordinary"),t=>{
    driftProbe(t,{delivery,mutate:({put})=>put(sample,meaningful+"test"+".only(\'selected\',()=>{});\\n"),ok:false,diagnostic:sample});
  });
}
`;
writeFileSync(source,tests+extra);
const result=spawnSync(process.execPath,['--test',source],{encoding:'utf8',timeout:120000});
console.log(result.stdout);if(result.stderr)console.error(result.stderr);
console.log(JSON.stringify({candidate:'8145b1992a10f2703ccb9a9f1ac9f28d4c675a92',codeHash:sha(code),originalTestsHash:sha(tests),ephemeralTestHash:sha(tests+extra),exitCode:result.status,newProbeCount:4,zeroInference:true}));
process.exitCode=result.status===0?0:1;
