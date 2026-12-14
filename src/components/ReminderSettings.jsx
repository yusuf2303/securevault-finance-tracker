import { useEffect, useState } from "react"
import { supabase } from "../supabaseClient"
import { isIos, isStandalone } from "../lib/install"

const pushSupported =
  typeof window !== "undefined" &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window

function keyToBytes(base64) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
}

function hourLabel(hour) {
  const suffix = hour < 12 ? "am" : "pm"
  const twelve = hour % 12 === 0 ? 12 : hour % 12
  return `${twelve}${suffix}`
}

async function subscribeThisDevice() {
  const permission = await Notification.requestPermission()
  if (permission !== "granted") {
    throw new Error("Notifications are blocked. Allow them for this site in your browser settings.")
  }
  const { data, error } = await supabase.functions.invoke("send-reminders", {
    body: { action: "public-key" }
  })
  if (error || !data?.publicKey) {
    throw new Error("Reminders aren't available right now. Try again later.")
  }
  const registration = await navigator.serviceWorker.ready
  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyToBytes(data.publicKey)
    })
  }
  const { endpoint, keys } = subscription.toJSON()
  const { error: saveError } = await supabase
    .from("push_subscriptions")
    .upsert(
      { endpoint, p256dh: keys.p256dh, auth: keys.auth, user_agent: navigator.userAgent.slice(0, 200) },
      { onConflict: "user_id,endpoint", ignoreDuplicates: true }
    )
  if (saveError) {
    throw saveError
  }
}

async function unsubscribeThisDevice() {
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (subscription) {
    await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint)
    await subscription.unsubscribe()
  }
}

export default function ReminderSettings({ userId }) {
  const [settings, setSettings] = useState(null)
  const [unavailable, setUnavailable] = useState(false)
  const [frequency, setFrequency] = useState("off")
  const [hour, setHour] = useState(20)
  const [status, setStatus] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    supabase
      .from("profiles")
      .select("reminder_frequency, reminder_hour, timezone")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return
        if (error || !data) {
          setUnavailable(true)
          return
        }
        setSettings(data)
        setFrequency(data.reminder_frequency)
        setHour(data.reminder_hour)
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  if (unavailable) {
    return null
  }

  const needsInstall = isIos() && !isStandalone()
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kuala_Lumpur"

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setStatus("")
    try {
      if (frequency !== "off") {
        await subscribeThisDevice()
      } else {
        await unsubscribeThisDevice()
      }
      const { error } = await supabase
        .from("profiles")
        .update({ reminder_frequency: frequency, reminder_hour: Number(hour), timezone })
        .eq("id", userId)
      if (error) throw error
      setSettings({ reminder_frequency: frequency, reminder_hour: Number(hour), timezone })
      setStatus(
        frequency === "off"
          ? "Reminders are off."
          : `Saved. You'll get a reminder ${frequency === "weekly" ? "on Sundays" : "each day"} at ${hourLabel(
              Number(hour)
            )} (${timezone}).`
      )
    } catch (error) {
      setStatus(error.message || "Couldn't save reminders.")
    }
    setSaving(false)
  }

  return (
    <section className="form-card settings-block">
      <h2>Reminders</h2>
      {!pushSupported ? (
        <p className="hint">This browser can't show notifications.</p>
      ) : needsInstall ? (
        <p className="hint">
          On iPhone and iPad, install SecureVault to your home screen first (Share, then Add to Home
          Screen), then open it from there to turn on reminders.
        </p>
      ) : !settings ? (
        <p className="hint">Loading...</p>
      ) : (
        <form className="stack-form" onSubmit={save}>
          <p className="hint">
            A gentle nudge to log your spending. Daily reminders are skipped if you've already added
            something that day.
          </p>
          <div className="segmented" role="group" aria-label="Reminder frequency">
            {["off", "daily", "weekly"].map((option) => (
              <button
                key={option}
                type="button"
                className={frequency === option ? "is-active" : ""}
                aria-pressed={frequency === option}
                onClick={() => setFrequency(option)}
              >
                {option === "off" ? "Off" : option === "daily" ? "Daily" : "Weekly (Sun)"}
              </button>
            ))}
          </div>
          {frequency !== "off" && (
            <label className="labelled-input">
              <span>Time</span>
              <select value={hour} onChange={(event) => setHour(event.target.value)}>
                {Array.from({ length: 24 }, (_, value) => (
                  <option key={value} value={value}>
                    {hourLabel(value)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button type="submit" className="button-primary" disabled={saving}>
            {saving ? "Saving..." : "Save reminders"}
          </button>
        </form>
      )}
      {status && <p role="status">{status}</p>}
    </section>
  )
}
