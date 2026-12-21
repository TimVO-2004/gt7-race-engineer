import {useEffect, useRef, useState} from "react"
import {configured, connect, type Feed} from "./session"
import type {Sample} from "./frame"
import "./sharing.css"

type Props = {sample?:Sample|null, simulated?:boolean, receive?:Feed}

export default function Sharing({sample, simulated=false, receive}: Props) {
  const session = useRef<ReturnType<typeof connect> | null>(null)
  const [status,setStatus] = useState("Disconnected")
  const [active,setActive] = useState(false)
  useEffect(()=>()=>session.current?.stop(),[])
  useEffect(()=>{
    if (sample) session.current?.publish(sample, simulated)
  },[sample,simulated])
  if (!configured) return <p>Firebase sharing unavailable. Set the Firebase client configuration and rebuild.</p>
  return <section className="panel">
    <h2>Firebase · {receive ? "Engineer" : "Driver"}</h2>
    <form className="sharing" onSubmit={event=>{
      event.preventDefault()
      if (session.current) return
      const form = event.currentTarget
      const values = new FormData(form)
      const field = (key:string)=>String(values.get(key))
      setActive(true)
      setStatus("Signing in…")
      try {
        session.current = connect(field("race"),field("email"),field("password"),(message,failed)=>{
        setStatus(message)
        if (failed) {
          session.current = null
          setActive(false)
        }
        },receive)
      } catch {
        setActive(false)
        setStatus("Invalid Firebase configuration")
      }
      form.reset()
    }}>
      {!active && <>
        <input aria-label="Email" name="email" placeholder="Email" type="email" required/>
        <input aria-label="Password" name="password" placeholder="Password" type="password" autoComplete="current-password" required/>
        <input aria-label="Session" name="race" placeholder="Session ID" pattern="[A-Za-z0-9_\-]{1,48}" required/>
        <button>{receive ? "Join session" : "Start Firebase sharing"}</button>
      </>}
      {active && <button type="button" onClick={()=>{
        session.current?.stop()
        session.current = null
        receive?.(null,Date.now())
        setActive(false)
        setStatus("Disconnected")
      }}>{receive ? "Leave session" : "Stop Firebase sharing"}</button>}
      <span role="status">{status}</span>
    </form>
  </section>
}
