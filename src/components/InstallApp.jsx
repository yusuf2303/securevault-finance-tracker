import { useEffect, useState } from "react"
import { canPromptInstall, isIos, isStandalone, onInstallChange, promptInstall } from "../lib/install"

export default function InstallApp() {
  const [available, setAvailable] = useState(canPromptInstall)

  useEffect(() => onInstallChange(() => setAvailable(canPromptInstall())), [])

  if (isStandalone()) {
    return null
  }

  if (available) {
    return (
      <section className="form-card settings-block install-card">
        <h2>Install SecureVault</h2>
        <p className="hint">
          Add it to your home screen. It opens like an app and you can add spending even without
          internet.
        </p>
        <button type="button" className="button-primary" onClick={promptInstall}>
          Install app
        </button>
      </section>
    )
  }

  if (isIos()) {
    return (
      <section className="form-card settings-block install-card">
        <h2>Install SecureVault</h2>
        <p className="hint">
          In Safari, tap the Share button, then <strong>Add to Home Screen</strong>. Reminders on
          iPhone only work from the installed app.
        </p>
      </section>
    )
  }

  return null
}
