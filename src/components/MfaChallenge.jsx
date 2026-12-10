import { useState } from "react"
import { supabase } from "../supabaseClient"

// Shown after the password step when the account has two-factor login on.
export default function MfaChallenge({ onVerified }) {
  const [code, setCode] = useState("")
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setMessage("")
    const { data } = await supabase.auth.mfa.listFactors()
    const factor = data?.totp?.[0]
    if (!factor) {
      setBusy(false)
      onVerified()
      return
    }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() })
    setBusy(false)
    if (error) {
      setMessage("That code didn't work. Try the newest code from your app.")
      setCode("")
      return
    }
    onVerified()
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>SecureVault</h1>
        <h2>Enter your code</h2>
        <p className="hint">Open your authenticator app and enter the 6-digit code for SecureVault.</p>
        <form onSubmit={submit}>
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
            autoFocus
            required
          />
          <button type="submit" disabled={busy || code.length !== 6}>
            {busy ? "Checking..." : "Verify"}
          </button>
        </form>
        <button type="button" onClick={() => supabase.auth.signOut()}>
          Use a different account
        </button>
        {message && <p>{message}</p>}
      </section>
    </main>
  )
}
