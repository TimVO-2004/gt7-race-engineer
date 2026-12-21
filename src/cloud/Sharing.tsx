import { configured } from "./session"
import type { useSharing } from "./useSharing"
import { Icon } from "../pitwall/UI"

export default function Sharing({
  cloud,
  driver = false,
}: {
  cloud: ReturnType<typeof useSharing>
  driver?: boolean
}) {
  if (!configured)
    return <p role="alert">Firebase configuration unavailable. Check your environment and rebuild.</p>
  const pending = !!cloud.race
  return (
    <form className="grid gap-4" onSubmit={cloud.submit}>
      {pending ? (
        <>
          <p role="status" className="font-mono break-all">
            {cloud.race} · {cloud.status}
          </p>
          <button type="button" className="btn" onClick={cloud.stop}>
            {cloud.joined ? "Stop Firebase sharing" : "Cancel"}
          </button>
        </>
      ) : (
        <>
          <p className="text-muted">
            Sign in with the {driver ? "Driver" : "Engineer"} account assigned to your race.
          </p>
          <label className="font-medium text-muted">
            Email
            <input className="field" name="email" type="email" autoComplete="username" required />
          </label>
          <label className="font-medium text-muted">
            Password
            <input
              className="field"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <label className="font-medium text-muted">
            Race session
            <input
              className="field font-mono"
              name="race"
              required
              pattern="[A-Za-z0-9_\-]{1,48}"
              title="1–48 letters, digits, underscores or hyphens"
              autoCapitalize="none"
              spellCheck={false}
            />
          </label>
          {cloud.failed && (
            <p role="alert" className="text-critical">
              {cloud.status}. Check your credentials, session ID and access rights.
            </p>
          )}
          <button className="primary">
            {driver ? "Start Firebase sharing" : "Join session"} <Icon name="arrow" />
          </button>
        </>
      )}
    </form>
  )
}
