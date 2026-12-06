import test from "node:test";
import assert from "node:assert/strict";
import { evaluateReminderBoardUi,IRIS_CHECKS,validateIrisReceipt,validateReminderBoardReceipt } from "../scripts/frontier-iris-evaluator.mjs";

test("fixture and candidate receipts cannot satisfy one another",()=>{
  const result=(ids)=>JSON.stringify({schema:1,checks:Object.fromEntries(ids.map(id=>[id,{pass:true}])),networkAttempts:0,browserSandbox:true});
  assert.equal(IRIS_CHECKS.length,10);
  const iris=result(IRIS_CHECKS);
  assert.equal(validateIrisReceipt(iris,0).status,"behavior-pass");
  assert.equal(validateReminderBoardReceipt(iris,0),false);
  const board=result(["RB01-create-and-tenant-cache-isolation","RB02-viewer-write-denied","RB03-offline-queue-retry","RB04-complete-reminder","RB05-notification-retry-after","RB06-responsive-mobile","RB07-no-external-network"]);
  assert.equal(validateReminderBoardReceipt(board,0),true);
  assert.equal(validateReminderBoardReceipt(board,1),false);
  assert.equal(validateReminderBoardReceipt(board.replace('"networkAttempts":0','"networkAttempts":1'),0),false);
  assert.equal(validateIrisReceipt(board,0).status,"infrastructure-or-incomplete");
});
test("synthetic reminder board passes isolated Chromium independently of candidate receipts",async()=>{
  const image=process.env.FRONTIER_IRIS_IMAGE;
  assert.match(image??"",/^sha256:[a-f0-9]{64}$/,"CI must select an immutable runner image");
  const result=await evaluateReminderBoardUi({image});
  assert.equal(result.passed,true,JSON.stringify(result));
  assert.equal(result.qualification,false);
  assert.equal(result.productionReady,false);
});
