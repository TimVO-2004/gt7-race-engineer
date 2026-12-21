import test from "node:test"
import assert from "node:assert/strict"
import {createRequire} from "node:module"
import {readFile,writeFile,mkdtemp,rm} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {runInNewContext} from "node:vm"

test("Electron IPC settings and race history in temporary userData",async t=>{
  const folder=await mkdtemp(join(tmpdir(),"gt7-test-"))
  t.after(()=>rm(folder,{recursive:true,force:true}))
  const file=new URL("../Electron/main.cjs",import.meta.url)
  const load=createRequire(file)
  const handlers=new Map()
  const electron={
    app:{getPath:()=>folder,on(){},whenReady:()=>({then:fn=>fn()})},
    ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},
    BrowserWindow:class {
      webContents={on(){},setWindowOpenHandler(){}}
      loadFile(){}
    }
  }
  runInNewContext(await readFile(file,"utf8"),{
    require:id=>id==="electron"?electron:load(id),console,__dirname:folder,
    MAIN_WINDOW_VITE_DEV_SERVER_URL:null,MAIN_WINDOW_VITE_NAME:"test"
  })
  assert.deepEqual([...handlers.keys()].sort(), [
    "gt7:connect","gt7:disconnect","race-history:delete","race-history:list","race-history:save",
    "settings:load","settings:save"
  ])
  const call=(name,value)=>handlers.get(name)(null,value)
  const settings=await call("settings:load")
  assert.equal(settings.telemetryUpdateInterval,100)
  // Een eerdere installatie kan onbekende velden hebben en het PS5-adres missen.
  const legacy=JSON.stringify({...settings,ps5IpAddress:undefined,retiredOption:true,refuelRate:4})
  const path=join(folder,"settings.json")
  await writeFile(path,legacy)
  const restored=await call("settings:load")
  assert.deepEqual({...restored},{...settings,refuelRate:4})
  assert.equal(await readFile(path,"utf8"),legacy)
  await call("settings:save",{...settings,telemetryUpdateInterval:250})
  await assert.rejects(call("settings:save",{...settings,telemetryUpdateInterval:10}))
  assert.equal((await call("settings:load")).telemetryUpdateInterval,250)
  const race={id:"test",laps:[]}
  await call("race-history:save",race)
  await call("race-history:save",race)
  assert.equal((await call("race-history:list")).length,1)
  await call("race-history:delete",race.id)
  assert.equal((await call("race-history:list")).length,0)
})
