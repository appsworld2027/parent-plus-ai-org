// Controller-owned methodology inputs. The plan and execution preflight use identical
// stage packets from the exact frozen source revision, not candidate-selected methods.
import { readFileSync } from "node:fs";
import { rubric } from "./frontier-admission.mjs";
import { prepareStageMethod } from "./stage-method.mjs";

export const FRONTIER_STAGE_BY_ROLE=Object.freeze({
  "maya-ai-pm":"ai:discovery","arjun-cpto":"ai:plan","iris-design":"ai:design",
  "kiran-pjm-a":"ai:lane-a","leela-pjm-b":"ai:lane-b","dev-coder":"ai:build",
  "tara-database":"ai:database","ravi-integration":"ai:integration",
  "quinn-qa":"ai:tests","rex-reviewer":"ai:review","sam-release":"ai:release-ops"
});
export function loadFrontierSourceInputs(rootUrl=new URL("../",import.meta.url)){
  const roleDefinitions={},stageMethods={};
  for(const {role} of rubric.roles){
    if(!Object.hasOwn(FRONTIER_STAGE_BY_ROLE,role))throw Error("missing canonical role stage");
    roleDefinitions[role]=readFileSync(new URL("org/agents/"+role+".md",rootUrl),"utf8");
    stageMethods[role]=prepareStageMethod({stage:FRONTIER_STAGE_BY_ROLE[role],role,rootUrl});
  }
  return {roleDefinitions,stageMethods};
}
