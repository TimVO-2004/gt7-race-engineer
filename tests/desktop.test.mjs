import test from "node:test"
import assert from "node:assert/strict"
import { EventEmitter } from "node:events"
import { createRequire } from "node:module"
import { readFile } from "node:fs/promises"
import { runInNewContext } from "node:vm"
import decoder from "../Electron/gt7Decoder.cjs"

test("preload exposes only settings, history and GT7 and removes subscriptions", async () => {
  const ipcRenderer = new EventEmitter()
  let api
  const contextBridge = {
    exposeInMainWorld(name, value) {
      assert.equal(name, "electronAPI")
      api = value
    },
  }
  runInNewContext(await readFile(new URL("../Electron/preload.cjs", import.meta.url), "utf8"), {
    require: () => ({ contextBridge, ipcRenderer }),
  })
  assert.deepEqual(Object.keys(api).sort(), [
    "connectGT7",
    "deleteRace",
    "disconnectGT7",
    "getRaceHistory",
    "getSettings",
    "onGT7Status",
    "onGT7Telemetry",
    "saveRace",
    "saveSettings",
  ])
  for (const [channel, subscribe] of [
    ["gt7:status", api.onGT7Status],
    ["gt7:telemetry", api.onGT7Telemetry],
  ]) {
    const received = []
    const off = subscribe((data) => received.push(data))
    ipcRenderer.emit(channel, {}, 1)
    off()
    ipcRenderer.emit(channel, {}, 2)
    assert.deepEqual(received, [1])
    assert.equal(ipcRenderer.listenerCount(channel), 0)
  }
})

test("offline GT7 receives a decoded fixture locally and stops both timers", async () => {
  const handlers = new Map(),
    timers = new Set(),
    events = []
  const address = "192.0.2.10"
  const socket = new EventEmitter()
  let closed = false,
    beats = 0
  socket.bind = (port) => {
    assert.equal(port, 33740)
    socket.emit("listening")
  }
  socket.send = (bytes, port, target) => {
    assert.deepEqual([bytes.toString(), port, target], ["A", 33739, address])
    beats++
  }
  socket.close = () => {
    closed = true
  }
  class BrowserWindow {
    static getAllWindows() {
      return [new BrowserWindow()]
    }
    webContents = {
      on() {},
      setWindowOpenHandler() {},
      send: (channel, data) => events.push([channel, data]),
    }
    isDestroyed() {
      return false
    }
    loadFile() {}
  }
  const modules = {
    electron: {
      BrowserWindow,
      app: { getPath: () => ".", on() {}, whenReady: () => Promise.resolve() },
      ipcMain: { handle: (name, fn) => handlers.set(name, fn) },
    },
    "node:fs/promises": { readFile: async () => JSON.stringify({ ps5IpAddress: address }) },
    "node:dgram": { createSocket: () => socket },
    // The test fixture has already been decrypted.
    "./gt7Decoder.cjs": { decodeGT7Packet: decoder.parseGT7Telemetry },
  }
  const file = new URL("../Electron/main.cjs", import.meta.url)
  const load = createRequire(file)
  runInNewContext(await readFile(file, "utf8"), {
    require: (id) => modules[id] ?? load(id),
    Buffer,
    __dirname: ".",
    MAIN_WINDOW_VITE_DEV_SERVER_URL: null,
    MAIN_WINDOW_VITE_NAME: "test",
    setInterval: (fn) => {
      timers.add(fn)
      return fn
    },
    clearInterval: (fn) => timers.delete(fn),
  })
  await Promise.resolve()
  await handlers.get("gt7:connect")()
  assert.equal(beats, 1)
  assert.equal(timers.size, 2)
  const packet = Buffer.alloc(0x94)
  packet.writeFloatLE(50, 0x4c)
  packet.writeInt32LE(81000, 0x7c)
  socket.emit("message", packet, { address: "192.0.2.11" })
  socket.emit("message", packet, { address })
  await handlers.get("gt7:disconnect")()
  socket.emit("message", packet, { address })
  const frames = events.filter(([channel]) => channel === "gt7:telemetry")
  assert.equal(frames.length, 1)
  assert.equal(frames[0][1].speed, 180)
  assert.equal(frames[0][1].lastLapMs, 81000)
  assert.equal(closed, true)
  assert.equal(timers.size, 0)
})
