import { useEffect, useRef, useState, type FormEvent } from "react"
import { connect, type Feed } from "./session"
import type { Sample } from "./frame"

export function useSharing(receive?: Feed, sample?: Sample | null, simulated = false) {
  const session = useRef<ReturnType<typeof connect> | null>(null)
  const [status, setStatus] = useState("Disconnected")
  const [race, setRace] = useState("")
  const [joined, setJoined] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => () => session.current?.stop(), [])
  useEffect(() => {
    if (sample) session.current?.publish(sample, simulated)
  }, [sample, simulated])

  function stop() {
    session.current?.stop()
    session.current = null
    receive?.(null, Date.now())
    setJoined(false)
    setFailed(false)
    setStatus("Disconnected")
    setRace("")
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (session.current) return
    const form = event.currentTarget
    const values = new FormData(form)
    const field = (key: string) => String(values.get(key))
    setStatus("Connecting")
    setFailed(false)
    setRace(field("race"))
    try {
      session.current = connect(
        field("race"),
        field("email"),
        field("password"),
        (state, error) => {
          setStatus(state)
          if (error) {
            session.current = null
            setFailed(true)
            setJoined(false)
            setRace("")
          } else if (state === "Connected") setJoined(true)
        },
        receive,
      )
    } catch {
      setStatus("Configuration error")
      setRace("")
      setFailed(true)
    }
    form.reset()
  }
  return { status, race, joined, failed, stop, submit }
}
