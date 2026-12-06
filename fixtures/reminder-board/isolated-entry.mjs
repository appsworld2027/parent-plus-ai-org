// Trusted, fixture-only runner. Never loads a candidate artifact.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { runReminderBoardUi } from "./reminder-board-ui.mjs";

function verifyOuterBoundary(){
 const status=readFileSync('/proc/self/status','utf8');
 const value=k=>status.split('\n').find(line=>line.startsWith(k+':'))?.split(':')[1].trim();
 const caps=['CapInh','CapPrm','CapEff','CapBnd','CapAmb'];
 if(process.getuid()!==1000||process.geteuid()!==1000||process.getgid()!==1000||process.getegid()!==1000||
    caps.some(k=>!/^0+$/.test(value(k)??''))||value('NoNewPrivs')!=='1'||value('Seccomp')!=='2')throw Error('outer sandbox boundary violation');
 // A direct chroot in the outer container must still fail at the kernel.
 // This also catches accidentally granting CAP_SYS_CHROOT while fixing startup.
 const deny=spawnSync('chroot',['/tmp','/bin/true'],{encoding:'utf8',timeout:3000,env:{PATH:'/usr/sbin:/usr/bin:/sbin:/bin',LC_ALL:'C'}});
 if(deny.error||deny.status!==125||!/Operation not permitted/.test(deny.stderr??''))throw Error('outer sandbox boundary violation');
}
let browser;
try {
  verifyOuterBoundary();
  browser = await chromium.launch({headless:true,chromiumSandbox:true,args:["--disable-dev-shm-usage"]});
  const {checks,networkAttempts}=await runReminderBoardUi(browser);
  console.log(JSON.stringify({schema:1,checks,networkAttempts,browserSandbox:true}));
  if(networkAttempts!==0||!Object.values(checks).every(c=>c.pass===true))process.exitCode=1;
} catch {
  console.error("Reminder board isolated browser unavailable");
  process.exitCode=2;
} finally {
  if(browser)await browser.close();
}
