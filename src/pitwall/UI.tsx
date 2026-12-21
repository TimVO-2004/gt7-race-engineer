import { useEffect, useRef, type ReactNode } from "react"
const glyphs = {
  flag: "M4 22V3m0 1c5-5 10 5 16 0v11c-6 5-11-5-16 0m5-12v11m6-9v11M4 9c5-5 10 5 16 0",
  grid: "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z",
  history: "M3 12a9 9 0 1 1 2.5 6.2M3 5v7h7m2-5v5l3 2",
  settings: "M4 7h16M4 17h16M8 4v6m8 4v6",
  pulse: "M2 12h5l3-7 4 14 3-7h5",
  clock: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  fuel: "M3 21h12M5 21V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v16M5 11h8m0 3h2a2 2 0 0 1 2 2v1a2 2 0 0 0 4 0V9l-4-4m4 6h-2l-2-3",
  radio:
    "M9 18h6m-3-6v9m0-9a1 1 0 1 0 0-2 1 1 0 0 0 0 2ZM7 6a7 7 0 0 0 0 10m10 0a7 7 0 0 0 0-10M4 3a11 11 0 0 0 0 16m16 0a11 11 0 0 0 0-16",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  external: "M13 4h7v7m0-7-9 9m7 0v7H4V6h7",
  share: "M12 15V3m-4 4 4-4 4 4M5 12v8h14v-8",
  monitor: "M3 4h18v13H3zm9 13v4m-5 0h10",
  layers: "m12 3 9 5-9 5-9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5",
  info: "M12 11v5m0-8v.1m9 3.9a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  exit: "M10 4H4v16h6m-1-8h12m-4-4 4 4-4 4",
  close: "m6 6 12 12M6 18 18 6",
  map: "m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zm6-3v15m6-12v15",
}
export type IconName = keyof typeof glyphs
export function Icon({ name, size = 17 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      className="shrink-0"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={glyphs[name]} />
    </svg>
  )
}

export function Dot({ tone = "bg-ok" }: { tone?: string }) {
  return <span aria-hidden="true" className={`inline-block size-2 shrink-0 rounded-full ${tone}`} />
}
export function Badge({
  children,
  tone = "text-signal",
  dot,
}: {
  children: ReactNode
  tone?: string
  dot?: string
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded border border-current/25 bg-current/5 px-2 py-1 font-mono text-xs font-medium ${tone}`}
    >
      {dot && <Dot tone={dot} />}
      {children}
    </span>
  )
}
export function Panel({
  title,
  icon,
  extra,
  children,
}: {
  title: string
  icon: IconName
  extra?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="min-w-0 rounded-lg border border-edge bg-panel">
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-edge px-4 py-1.5">
        <h2 className="flex items-center gap-2.5 font-semibold">
          <span className="text-signal">
            <Icon name={icon} />
          </span>
          {title}
        </h2>
        {extra}
      </header>
      {children}
    </section>
  )
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => {
      dialog?.close()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={onClose}
      aria-labelledby="dialog-title"
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-edge bg-panel p-5 text-ink backdrop:bg-black/70"
    >
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold" id="dialog-title">
          {title}
        </h2>
        <button className="btn w-11 px-0" onClick={onClose} aria-label="Close dialog">
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  )
}
