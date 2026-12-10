import { useCallback, useEffect, useState } from "react"
import { supabase } from "../supabaseClient"

export default function TwoFactor() {
  const [factor, setFactor] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [enrolling, setEnrolling] = useState(null)
  const [code, setCode] = useState("")
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data } = await supabase.auth.mfa.listFactors()
    setFactor(data?.totp?.[0] ?? null)
    setLoaded(true)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  async function startEnroll() {
    setBusy(true)
    setMessage("")
    // Clear any half-finished setup from before
    const { data: all } = await supabase.auth.mfa.listFactors()
    for (const old of all?.all ?? []) {
      if (old.status === "unverified") {
        await supabase.auth.mfa.unenroll({ factorId: old.id })
      }
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}`
    })
    setBusy(false)
    if (error) {
      setMessage(error.message)
      return
    }
    setEnrolling({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
  }

  async function verify(event) {
    event.preventDefault()
    setBusy(true)
    setMessage("")
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: enrolling.id,
      code: code.trim()
    })
    setBusy(false)
    if (error) {
      setMessage("That code didn't work. Check the time on your phone and try the newest code.")
      return
    }
    setEnrolling(null)
    setCode("")
    setMessage("Two-factor login is on.")
    load()
  }

  async function cancelEnroll() {
    if (enrolling) {
      await supabase.auth.mfa.unenroll({ factorId: enrolling.id })
    }
    setEnrolling(null)
    setCode("")
  }

  async function turnOff() {
    if (!window.confirm("Turn off two-factor login? Your account will only need your password.")) {
      return
    }
    setBusy(true)
    const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id })
    setBusy(false)
    if (error) {
      setMessage(error.message)
      return
    }
    // Refresh the session so it no longer claims a second factor
    await supabase.auth.refreshSession()
    setMessage("Two-factor login is off.")
    load()
  }

  if (!loaded) {
    return null
  }

  return (
    <section className="form-card settings-block">
      <h2>Two-factor login</h2>
      {factor ? (
        <>
          <p className="hint">
            On. Each login asks for a 6-digit code from your authenticator app.
          </p>
          <button type="button" className="button-secondary" disabled={busy} onClick={turnOff}>
            Turn off
          </button>
        </>
      ) : enrolling ? (
        <form className="stack-form" onSubmit={verify}>
          <p className="hint">
            Scan this with Google Authenticator, Microsoft Authenticator, 1Password or similar. Then
            enter the 6-digit code it shows.
          </p>
          <img className="totp-qr" src={enrolling.qr} alt="QR code for your authenticator app" />
          <p className="hint">
            Can't scan? Enter this key: <code className="totp-secret">{enrolling.secret}</code>
          </p>
          <label className="labelled-input">
            <span>6-digit code</span>
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              required
            />
          </label>
          <div className="form-actions">
            <button type="submit" className="button-primary" disabled={busy || code.length !== 6}>
              Turn on
            </button>
            <button type="button" className="button-secondary" onClick={cancelEnroll}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="hint">
            Optional. Adds a code from an authenticator app when you log in, so a leaked password
            isn't enough to open your account.
          </p>
          <button type="button" className="button-primary" disabled={busy} onClick={startEnroll}>
            Set up two-factor login
          </button>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  )
}
