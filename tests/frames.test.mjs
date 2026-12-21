import test from "node:test"
import assert from "node:assert/strict"
import {encode, valid, stale, consumption} from "../src/cloud/frame.ts"
import {generateTelemetry, RACE_DURATION} from "../src/simulation/telemetry.ts"
import decoder from "../Electron/gt7Decoder.cjs"

test("simulation and allowlist",()=>{
  for(let t=0;t<RACE_DURATION;t+=0.1){
    const frame=encode({...generateTelemetry(t),ip:"private"},true,100)
    assert.ok(valid(frame))
    assert.ok(!("ip" in frame))
  }
})
test("decoder lap fields, age and consumption",()=>{
  const packet=Buffer.alloc(0x94)
  packet.writeInt32LE(81000,0x7c)
  const frame=encode(decoder.parseGT7Telemetry(packet),false,100)
  assert.equal(frame.p,81000)
  assert.ok(valid(frame))
  assert.equal(stale(frame,3100),false)
  assert.equal(stale(frame,3101),true)
  assert.equal(valid({...frame,a:101}),false)
  assert.equal(consumption({...frame,l:1,f:12},{...frame,l:2,f:10}).fuelUsed,2)
  assert.equal(consumption({...frame,l:1,f:12},{...frame,l:3,f:10}),null)
})
