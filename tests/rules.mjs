import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {initializeApp,deleteApp} from "firebase/app"
import {getDatabase,connectDatabaseEmulator,ref,get,set,onValue,goOffline,goOnline} from "firebase/database"
import {encode} from "../src/cloud/frame.ts"
import {generateTelemetry} from "../src/simulation/telemetry.ts"

test("isolated sessions, four subscribers and reconnect",{timeout:30000},async t=>{
  const ns="demo-gt7"
  async function seed(path,body){
    const result=await fetch("http://127.0.0.1:9000/"+path+".json?ns="+ns,{
      method:"PUT",headers:{Authorization:"Bearer owner"},body:JSON.stringify(body)})
    assert.ok(result.ok,await result.text())
  }
  await seed(".settings/rules",JSON.parse(readFileSync("database.rules.json")))
  await seed("",{access:{race:{driver:"driver",engineers:{a:true,b:true,c:true,d:true}},other:{driver:"other"}}})
  function client(uid){
    const app=initializeApp({projectId:ns,databaseURL:"https://"+ns+".firebaseio.com"},uid||"guest")
    const db=getDatabase(app)
    connectDatabaseEmulator(db,"127.0.0.1",9000,uid?{mockUserToken:{sub:uid}}:{})
    t.after(()=>{goOffline(db);return deleteApp(app)})
    return db
  }
  const driver=client("driver"), guest=client(), engineers=["a","b","c","d"].map(client)
  const live=db=>ref(db,"live/race")
  const frame=()=>encode(generateTelemetry(10),true,Date.now())
  const seen=engineers.map(db=>new Promise((resolve,reject)=>{
    const off=onValue(live(db),snap=>{if(snap.exists())resolve(snap.val())},reject)
    t.after(off)
  }))
  assert.equal((await get(ref(driver,"access/race/driver"))).val(),"driver")
  await assert.rejects(get(ref(engineers[0],"access/race/driver")),/permission/i)
  await assert.rejects(set(ref(driver,"access/race/driver"),"a"),/permission/i)
  const first=frame()
  await set(live(driver),first)
  for(const x of await Promise.all(seen))assert.deepEqual(x,first)
  for(const db of [driver,guest])await assert.rejects(get(live(db)),/permission/i)
  for(const db of [guest,engineers[0]])await assert.rejects(set(live(db),frame()),/permission/i)
  await assert.rejects(get(ref(engineers[0],"live/other")),/permission/i)
  await assert.rejects(set(ref(driver,"live/other"),frame()),/permission/i)
  await assert.rejects(get(ref(driver,"access")),/permission/i)
  for(const bad of [{a:101},{g:"x"},{ip:"private"},{t:1},{r:null},{f:"x"}])
    await assert.rejects(set(live(driver),{...frame(),...bad}),/permission/i)
  goOffline(engineers[0])
  const next={...frame(),v:123}
  await set(live(driver),next)
  goOnline(engineers[0])
  await new Promise((resolve,reject)=>{
    const off=onValue(live(engineers[0]),s=>{if(s.val()?.t===next.t)resolve()},reject)
    t.after(off)
  })
})
