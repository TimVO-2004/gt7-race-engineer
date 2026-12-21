import type { EngineerMessage } from "../engineer/messageEngine"
import { Panel } from "../pitwall/UI"

const tones = { info: "text-signal", warning: "text-warn", success: "text-ok" }
export default function RaceEngineerMessages({
  messages,
  onClear,
}: {
  messages: EngineerMessage[]
  onClear?: () => void
}) {
  return (
    <Panel
      title="Engineer Messages"
      icon="radio"
      extra={
        <span className="font-mono text-xs text-muted">
          {messages.length} {messages.length === 1 ? "NOTE" : "NOTES"}
        </span>
      }
    >
      {messages.length ? (
        <ul className="max-h-96 divide-y divide-edge overflow-auto px-4">
          {messages.map((m) => (
            <li className="py-2.5" key={m.id}>
              <div className="flex flex-wrap gap-2 font-mono text-xs">
                <span className="text-muted">
                  {m.timestamp} {m.lap ? "L" + m.lap : ""}
                </span>
                <span className={tones[m.type]}>{m.title.toUpperCase()}</span>
              </div>
              <p className="mt-1 leading-snug">{m.text}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-4 text-muted">No messages yet.</p>
      )}
      {onClear && messages.length > 0 && (
        <button className="btn m-3" onClick={onClear}>
          Clear messages
        </button>
      )}
    </Panel>
  )
}
