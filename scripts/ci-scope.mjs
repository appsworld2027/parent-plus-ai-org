// Deterministic CI routing. Unknown/incomplete PR file inventory runs every safe regression.
import {readFileSync,appendFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export const PATHS={
  "plan": [
    "scripts/frontier-plan-producer.mjs",
    "scripts/frontier-stage-inputs.mjs",
    "scripts/frontier-execution-preflight.mjs",
    "scripts/frontier-observed-execution.mjs",
    "trial/frontier-fcc-offline/**",
    "governance/FRONTIER_OBSERVED_EXECUTION.md",
    "scripts/stage-method.mjs",
    "scripts/course-pilot/eligibility.mjs",
    "scripts/frontier-receipts.mjs",
    "governance/STAGE_METHODS.json",
    "tests/frontier-execution-preflight.test.mjs",
    "governance/FRONTIER_EXECUTION_PREFLIGHT.md",
    "scripts/frontier-casebook.mjs",
    "scripts/frontier-admission.mjs",
    "tests/frontier-plan-producer.test.mjs",
    "tests/frontier-casebook.test.mjs",
    "tests/frontier-admission.test.mjs",
    "governance/FRONTIER_PLAN_PRODUCER.md"
  ],
  "receipt": [
    "scripts/frontier-*.mjs",
    "tests/frontier-*.test.mjs",
    "governance/FRONTIER*",
    "fixtures/frontier/**"
  ],
  "iris": [
    "scripts/frontier-iris-evaluator.mjs",
    "tests/frontier-iris-evaluator.test.mjs",
    "fixtures/frontier/iris-**",
    "fixtures/frontier/iris-runner/**",
    "fixtures/reminder-board/**",
    "tests/test_reminder_board.py",
    "tests/reminder-board-browser.test.mjs",
    "governance/FRONTIER_IRIS_BROWSER.md"
  ],
  "inventory": [
    "scripts/repository-inventory.mjs",
    "scripts/ci-scope.mjs",
    "tests/repository-inventory.test.mjs",
    "tests/ci-scope.test.mjs",
    "trial/branch-archive/current-audit/**"
  ]
};
const escapeRE=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function matches(path,pattern){
  const expr=pattern.split(/(\*\*|\*)/).map(x=>x==='**'?'.*':x==='*'?'[^/]*':escapeRE(x)).join('');
  return new RegExp('^'+expr+'$').test(path);
}
export function scopeForPaths(paths,{complete=true}={}){
 const all=!complete||paths.includes('.github/workflows/quality.yml');
 return Object.fromEntries(Object.entries(PATHS).map(([k,ps])=>[k,all||paths.some(path=>ps.some(p=>matches(path,p)))]));
}
export function scopeFromPages(pages,expected){
 const valid=Array.isArray(pages)&&pages.every(Array.isArray);
 const files=valid?pages.flat():[];
 const complete=valid&&Number.isSafeInteger(expected)&&expected>=0&&files.length===expected&&files.every(f=>typeof f?.filename==='string');
 return scopeForPaths(files.flatMap(f=>[f.filename,f.previous_filename].filter(x=>typeof x==='string')),{complete});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 let result;
 try{result=scopeFromPages(JSON.parse(readFileSync(process.argv[2],'utf8')),Number(process.argv[3]));}catch{result=scopeForPaths([],{complete:false});}
 for(const [k,v] of Object.entries(result))appendFileSync(process.env.GITHUB_OUTPUT,k+'='+v+'\n');
 console.log('CI_SCOPE '+JSON.stringify(result));
}
