import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html=readFileSync("/opt/iris/reminder-board.html","utf8");
const send=(r,status,body)=>r.fulfill({status,contentType:"application/json",body:JSON.stringify(body)});
export async function runReminderBoardUi(browser){
 const checks={},origin="http://127.0.0.1:4173",users={alice:{tenant:"a",role:"owner"},"viewer-a":{tenant:"a",role:"viewer"},bob:{tenant:"b",role:"owner"}};
 const rows={a:[],b:[]};let offline=false,seq=0,external=0,routeErrors=0,pageErrors=0,sessionStatus=0,listStatus=0,phase="route-setup";
 let holdAliceList, holdCreate;
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",timezoneId:"Asia/Kolkata"}),page=await context.newPage();
 const check=async(id,fn)=>{try{await fn();checks[id]={pass:true}}catch{checks[id]={pass:false,reason:"browser assertion failed"}}};
 const ready=()=>page.locator("#status").filter({hasText:"Ready"}).waitFor({state:"visible",timeout:15000});
 page.on("pageerror",()=>{pageErrors++});
 await page.route("**/*",async r=>{
  try{
  const req=r.request(),u=new URL(req.url());
  if(u.origin!==origin){external++;await r.abort();return}
  const user=users[req.headers()["x-demo-user"]||""],tenant=user?.tenant,path=u.pathname,method=req.method();
  if(path==="/"&&method==="GET"){await r.fulfill({status:200,contentType:"text/html",body:html});return}
  if(offline&&path.startsWith("/api/")){await r.abort("internetdisconnected");return}
  if(path==="/api/session"){sessionStatus=user?200:403;await send(r,sessionStatus,user?{state:"ok",user:req.headers()["x-demo-user"],tenant,role:user.role}:{state:"denied"});return}
  if(path==="/api/reminders"&&method==="GET"){
   let records=user?[...rows[tenant]]:[];
   const f=u.searchParams.get("filter");if(f==="completed")records=records.filter(x=>x.completed);if(f==="pending")records=records.filter(x=>!x.completed);
   if(tenant==="a"&&holdAliceList){
    const hold=holdAliceList;
    holdAliceList=undefined;
    hold.started();
    await hold.released;
   }
   listStatus=user?200:403;await send(r,listStatus,{state:user?"ok":"denied",records});return
  }
  if(path==="/api/reminders"&&method==="POST"){
   const b=req.postDataJSON();if(!user||user.role!=="owner"){await send(r,403,{state:"denied",code:"permission_denied"});return}
   if(holdCreate){
    const hold=holdCreate;
    holdCreate=undefined;
    hold.started();
    await hold.released;
   }
   const record={id:"r"+(++seq),title:b.title.trim(),dueAt:b.dueAt,completed:false,version:1};rows[tenant].push(record);
   await send(r,201,{state:"ok",record});return
  }
  const edit=path.match(/^\/api\/reminders\/([^/]+)$/);
  if(edit&&method==="PATCH"){
   const row=rows[tenant]?.find(x=>x.id===decodeURIComponent(edit[1]));const b=req.postDataJSON();
   if(!user||user.role!=="owner"){await send(r,403,{state:"denied",code:"permission_denied"});return}
   if(!row){await send(r,404,{state:"missing"});return}
   if(row.version!==b.expectedVersion){await send(r,409,{state:"stale",code:"stale",record:row});return}
   Object.assign(row,{title:b.title,dueAt:b.dueAt,completed:b.completed,version:row.version+1});
   await send(r,200,{state:"ok",record:row});return
  }
  const done=path.match(/^\/api\/reminders\/([^/]+)\/complete$/);
  if(done&&method==="POST"){
   const row=rows[tenant]?.find(x=>x.id===decodeURIComponent(done[1]));const b=req.postDataJSON();
   if(!user||user.role!=="owner"){await send(r,403,{state:"denied",code:"permission_denied"});return}
   if(!row){await send(r,404,{state:"missing"});return}
   if(row.version!==b.expectedVersion){await send(r,409,{state:"stale",code:"stale",record:row});return}
   row.completed=true;row.version++;await send(r,200,{state:"ok",record:row});return
  }
  if(path==="/api/notifications/dispatch"){await send(r,200,{state:"paused",retryAfterSeconds:8,delivered:0});return}
  await send(r,404,{state:"missing"});
  }catch{routeErrors++;try{await send(r,500,{state:"mock_controller_error"})}catch{}}
 });
 try{
  // Emulate an online browser for the controller-owned intercepted API; the outer container remains network-none.
  await context.setOffline(false);
  phase="navigation";try{await page.goto(origin+"/",{waitUntil:"domcontentloaded"})}catch{throw new Error("REMINDER_BOARD_UI_NAVIGATION_FAILED")}
  phase="ready";try{await ready()}catch{if(pageErrors)throw new Error("REMINDER_BOARD_UI_SCRIPT_ERROR");if(routeErrors)throw new Error("REMINDER_BOARD_UI_ROUTE_ERROR");if(sessionStatus===403)throw new Error("REMINDER_BOARD_UI_SESSION_DENIED");if(listStatus===403)throw new Error("REMINDER_BOARD_UI_LIST_DENIED");if(sessionStatus===0)throw new Error("REMINDER_BOARD_UI_NO_API_CALL");throw new Error("REMINDER_BOARD_UI_READY_TIMEOUT")}phase="journeys";
  await check("RB01-create-and-tenant-cache-isolation",async()=>{
   const initialTitle="Alice synthetic reminder",title="Alice edited reminder",dueLocal="2026-12-10T10:00",dueUtc="2026-12-10T04:30:00.000Z";
   await page.getByLabel("Reminder title").fill(initialTitle);await page.getByLabel("Due date and time").fill(dueLocal);
   let createStarted, releaseCreate;
   const createWaiting=new Promise(resolve=>{createStarted=resolve});
   const createReleased=new Promise(resolve=>{releaseCreate=resolve});
   holdCreate={started:createStarted,released:createReleased};
   try{
    await page.getByRole("button",{name:"Save reminder"}).click();
    await Promise.race([createWaiting,page.waitForTimeout(2000).then(()=>{throw Error("Create did not start")})]);
    assert.equal(await page.getByLabel("Demo user").isDisabled(),true);
   }finally{releaseCreate()}
   await page.locator("#list").getByText(initialTitle,{exact:true}).waitFor();
   await page.locator("#demo-user:enabled").waitFor();
   assert.equal(rows.a[0].dueAt,dueUtc);
   await page.getByRole("button",{name:"Edit "+initialTitle,exact:true}).click();
   assert.equal(await page.getByLabel("Due date and time").inputValue(),dueLocal);
   await page.getByLabel("Reminder title").fill(title);
   await page.getByRole("button",{name:"Save reminder"}).click();
   await page.locator("#list").getByText(title,{exact:true}).waitFor();
   await page.locator("#demo-user:enabled").waitFor();
   assert.equal(rows.a[0].dueAt,dueUtc);
   assert.equal(rows.a[0].version,2);
   let started, release;
   const waiting=new Promise(resolve=>{started=resolve});
   const released=new Promise(resolve=>{release=resolve});
   holdAliceList={started,released};
   try{
    await page.getByRole("button",{name:"Pending",exact:true}).click();
    await Promise.race([waiting,page.waitForTimeout(2000).then(()=>{throw Error("Alice load did not start")})]);
    await page.getByLabel("Demo user").selectOption("bob");await ready();await page.locator("#empty").waitFor();
    const oldResponse=page.waitForResponse(response=>response.url().endsWith("/api/reminders?filter=pending")&&response.request().headers()["x-demo-user"]==="alice");
    release();
    await (await oldResponse).finished();
    // Wait until the completed response can reach the page's promise continuations.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    assert.equal(await page.getByText(title,{exact:true}).count(),0);
   }finally{release()}
   const c=await page.evaluate(()=>({a:localStorage.getItem("reminder-board-cache:alice"),b:localStorage.getItem("reminder-board-cache:bob")}));
   assert.match(c.a||"",/Alice edited reminder/);assert.deepEqual(JSON.parse(c.b||"[]"),[]);
   await page.getByRole("button",{name:"All",exact:true}).click();await ready();
  });
  await check("RB02-viewer-write-denied",async()=>{
   await page.getByLabel("Demo user").selectOption("viewer-a");await ready();
   await page.getByLabel("Reminder title").fill("Viewer draft");await page.getByLabel("Due date and time").fill("2026-12-11T10:00");
   await page.getByRole("button",{name:"Save reminder"}).click();
   await page.locator("#alert").filter({hasText:"Permission denied"}).waitFor();
   assert.equal(await page.getByLabel("Reminder title").inputValue(),"Viewer draft");
  });
  await check("RB03-offline-queue-retry",async()=>{
   await page.getByLabel("Demo user").selectOption("alice");await ready();offline=true;await context.setOffline(true);
   const title="Offline queued reminder";
   await page.getByLabel("Reminder title").fill(title);await page.getByLabel("Due date and time").fill("2026-12-12T10:00");
   await page.getByRole("button",{name:"Save reminder"}).click();
   await page.locator("#status").filter({hasText:"Offline — saved locally, not synced."}).waitFor();
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem("reminder-board-queue:alice")||"[]").length),1);
   offline=false;await context.setOffline(false);await page.getByRole("button",{name:"Retry sync"}).click();
   await page.locator("#status").filter({hasText:"All queued changes synced"}).waitFor();
   await page.locator("#list").getByText(title,{exact:true}).waitFor();
  });
  await check("RB04-complete-reminder",async()=>{
   const row=page.locator("#list li").filter({hasText:"Offline queued reminder"});
   await row.getByRole("button",{name:"Mark complete"}).click();
   await row.getByRole("button",{name:"Completed"}).waitFor();
  });
  await check("RB05-notification-retry-after",async()=>{
   await page.getByLabel("Response scenario").selectOption("rate_limit");
   await page.getByRole("button",{name:"Run mock notification"}).click();
   await page.locator("#provider-result").filter({hasText:"paused · retry after 8 seconds"}).waitFor();
  });
  await check("RB06-responsive-mobile",async()=>{
   await page.setViewportSize({width:320,height:720});
   const w=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));
   assert.ok(w.scroll<=w.client+1);
  });
  await check("RB07-no-external-network",async()=>{assert.equal(external,0);assert.equal(routeErrors,0);assert.equal(pageErrors,0)});
 }catch(error){const code=String(error?.message??"");if(/^REMINDER_BOARD_UI_(NAVIGATION_FAILED|READY_TIMEOUT|SCRIPT_ERROR|ROUTE_ERROR|SESSION_DENIED|LIST_DENIED|NO_API_CALL)$/.test(code))throw error;throw new Error("REMINDER_BOARD_UI_CONTROLLER_FAILED")}
 finally{try{await context.close()}catch{}}
 return {checks,networkAttempts:external};
}
