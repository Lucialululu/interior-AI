import { useState, type FormEvent } from 'react'
import { api } from '../gallery/source'
import { connect } from '../gallery/store'

/** Shown on other devices until the passcode has been entered once. */
export function Passcode() {
  const [passcode, setPasscode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passcode }) })
      connect()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form className="centre" onSubmit={submit}>
      <label htmlFor="passcode">Passcode</label>
      <input
        id="passcode"
        type="password"
        autoComplete="current-password"
        autoCapitalize="none"
        autoFocus
        required
        value={passcode}
        aria-invalid={!!error}
        aria-describedby="passcode-error"
        onChange={(e) => setPasscode(e.target.value)}
      />
      <button type="submit" className="pill" disabled={busy}>
        Open gallery
      </button>
      <p id="passcode-error" role="alert">
        {error}
      </p>
    </form>
  )
}
