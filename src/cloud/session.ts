import { initializeApp, deleteApp } from "firebase/app"
import { initializeAuth, inMemoryPersistence, signInWithEmailAndPassword } from "firebase/auth"
import { getDatabase, onValue, ref, set, goOffline } from "firebase/database"
import { encode, valid, type Sample, type Frame } from "./frame"

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}
export const configured = Object.values(config).every(Boolean)
export type Feed = (frame: Frame | null, now: number) => void

export function connect(
  race: string,
  email: string,
  password: string,
  status: (text: string, failed?: boolean) => void,
  receive?: Feed,
) {
  const app = initializeApp(config, crypto.randomUUID())
  const auth = initializeAuth(app, { persistence: inMemoryPersistence })
  const db = getDatabase(app)
  const target = ref(db, "live/" + race)
  const cleanup: Array<() => void> = []
  let closed = false,
    online = false,
    offset = 0,
    last = 0
  let authorized = false
  let latest: Frame | null = null
  function stop() {
    if (closed) return
    closed = true
    cleanup.forEach((fn) => fn())
    goOffline(db)
    void deleteApp(app)
  }
  function fail(error?: unknown) {
    if (closed) return
    stop()
    receive?.(null, Date.now())
    const code = String((error as { code?: string })?.code ?? "")
    status(
      code === "auth/network-request-failed"
        ? "Connection failed"
        : code.startsWith("auth/")
          ? "Authentication failed"
          : !error || /permission/i.test(code)
            ? "Permission denied"
            : "Connection failed",
      true,
    )
  }
  void signInWithEmailAndPassword(auth, email, password)
    .then(() => {
      if (closed) return
      cleanup.push(
        onValue(ref(db, ".info/serverTimeOffset"), (snap) => {
          offset = snap.val() ?? 0
        }),
      )
      cleanup.push(
        onValue(ref(db, ".info/connected"), (snap) => {
          online = snap.val() === true
          if (closed) return
          status(!authorized ? "Connecting" : online ? "Connected" : "Reconnecting")
          if (!online) {
            latest = null
            receive?.(null, Date.now())
          }
        }),
      )
      function accepted() {
        if (closed) return
        authorized = true
        if (online) status("Connected")
      }
      if (!receive) {
        cleanup.push(
          onValue(
            ref(db, "access/" + race + "/driver"),
            (snap) => {
              if (closed) return
              if (snap.val() !== auth.currentUser?.uid) return fail()
              accepted()
            },
            fail,
          ),
        )
      } else {
        const tick = () => {
          if (!closed && authorized && online) receive(latest, Date.now() + offset)
        }
        cleanup.push(
          onValue(
            target,
            (snap) => {
              if (closed) return
              if (!authorized) accepted()
              latest = snap.val()
              if (latest && !valid(latest)) return fail(new Error("Invalid frame"))
              tick()
            },
            fail,
          ),
        )
        const timer = window.setInterval(tick, 1000)
        cleanup.push(() => window.clearInterval(timer))
      }
    })
    .catch(fail)
  return {
    stop,
    publish(sample: Sample, simulated: boolean) {
      const now = Date.now() + offset
      if (closed || !online || !authorized || receive || now - last < 40) return
      const frame = encode(sample, simulated, now)
      if (!valid(frame)) return
      last = now
      void set(target, frame).catch(fail)
    },
  }
}
