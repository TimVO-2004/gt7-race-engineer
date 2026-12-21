import type { ReactNode } from "react"
import { Badge, Dot, Icon, type IconName } from "./UI"
import "../App.css"

const nav = [
  { name: "Dashboard", icon: "grid" },
  { name: "Strategy", icon: "fuel" },
  { name: "Coaching", icon: "pulse" },
  { name: "Race History", icon: "history" },
  { name: "Settings", icon: "settings" },
] as const satisfies readonly { name: string; icon: IconName }[]
export type Page = (typeof nav)[number]["name"]
type Props = {
  page?: Page
  navigate?: (name: Page) => void
  firebase: string
  ps5?: string
  source: string
  session: string
  action?: ReactNode
  controls?: ReactNode
  children: ReactNode
}
export default function Shell({
  page = "Dashboard",
  navigate,
  firebase,
  ps5,
  source,
  session,
  action,
  controls,
  children,
}: Props) {
  const isDriver = !!navigate
  const pages = isDriver ? nav : nav.slice(0, 1)
  const simulation = source.startsWith("Simulation")
  const statuses = [
    ["PS5", ps5 ?? (source === "GT7" ? "Remote feed" : "Unknown")],
    ["Firebase", firebase],
    ["Simulation", simulation ? (source === "Simulation" ? "Running" : "Finished") : isDriver ? "Off" : "—"],
    ["Race session", session],
  ]
  const statusList = statuses.map(([key, value]) => (
    <li key={key} className="flex items-center gap-2 text-[13px]">
      <Dot
        tone={
          ["Connected", "Running", "Active", "Remote feed"].includes(value)
            ? "bg-ok"
            : /failed|denied|Error/.test(value)
              ? "bg-critical"
              : /Connecting|Reconnecting|Waiting|Stale/.test(value)
                ? "bg-warn"
                : "bg-muted"
        }
      />
      <span className="shrink-0 text-muted">{key}</span>
      <span className="ml-auto text-right font-mono text-xs">{value}</span>
    </li>
  ))
  const subtitle = {
    Dashboard: isDriver ? "Live telemetry, timing and race strategy" : "Remote timing, fuel and pit strategy",
    Strategy: "Fuel consumption and pitstop planning",
    Coaching: "Lap time analysis and driving telemetry",
    "Race History": "Review saved race sessions and lap performance.",
    Settings: "Display, connections and race strategy preferences.",
  }
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="flex flex-col border-b border-edge bg-panel lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div className="flex min-h-[69px] items-center gap-3 border-b border-edge px-4">
          <div className="grid size-9 shrink-0 place-items-center rounded-md border border-signal/30 bg-signal/10 text-signal">
            <Icon name="flag" size={20} />
          </div>
          <div>
            <div className="font-semibold tracking-tight">GT7 Race Engineer</div>
            <div className="mt-0.5 font-mono text-xs tracking-widest text-muted">PITWALL SYSTEM</div>
          </div>
        </div>
        <nav aria-label="Workspace" className="px-3 py-3 lg:py-5">
          <div className="mb-2 hidden px-2 font-mono text-xs tracking-widest text-muted lg:block">
            WORKSPACE
          </div>
          <div className="flex flex-wrap gap-1 lg:flex-col">
            {pages.map((n) => (
              <button
                key={n.name}
                aria-current={page === n.name ? "page" : undefined}
                onClick={() => {
                  if (navigate) navigate(n.name)
                  window.scrollTo(0, 0)
                }}
                className={`flex min-h-11 items-center gap-2.5 rounded-md border px-2.5 text-left font-medium ${page === n.name ? "border-signal/25 bg-signal/10 text-signal" : "border-transparent text-muted hover:bg-base hover:text-ink"}`}
              >
                <Icon name={n.icon} />
                {n.name}
              </button>
            ))}
          </div>
        </nav>
        <div className="mx-4 mt-auto hidden border-t border-edge py-4 lg:block">
          <h2 className="mb-3 font-mono text-xs tracking-widest text-muted">CONNECTIONS</h2>
          <ul className="grid gap-3">{statusList}</ul>
        </div>
        <div className="hidden items-center justify-between gap-2 border-t border-edge px-4 py-4 font-mono text-xs text-muted lg:flex">
          <span>GT7 PITWALL</span>
          <span>{isDriver ? "DRIVER" : "WEB"}</span>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex min-h-[69px] flex-wrap items-center justify-between gap-2 border-b border-edge bg-base px-4 py-2 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-muted">
              <Icon name={isDriver ? "monitor" : "layers"} />
            </span>
            <span className="font-medium">{isDriver ? "Driver Console" : "Engineer Web"}</span>
            <span className="text-edge">/</span>
            <Badge
              tone={
                simulation || source === "Stale"
                  ? "text-warn"
                  : source === "GT7" && session === "Active"
                    ? "text-ok"
                    : "text-muted"
              }
              dot="bg-current"
            >
              {source.toUpperCase()}
            </Badge>
          </div>
          {controls}
        </header>
        <main className="mx-auto max-w-[1700px] px-4 pt-4 pb-5 sm:px-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-[27px] leading-tight font-semibold tracking-tight">
                {page === "Dashboard" ? (isDriver ? "Race Dashboard" : "Engineer Dashboard") : page}
              </h1>
              <p className="mt-1 text-muted">{subtitle[page]}</p>
            </div>
            {action}
          </div>
          {children}
          <ul
            className="mt-4 grid gap-2 rounded-md border border-edge bg-panel p-3 sm:grid-cols-2 lg:hidden"
            aria-label="Connection status"
          >
            {statusList}
          </ul>
        </main>
      </div>
    </div>
  )
}
