import { useState } from "react"
import { COMMON_CURRENCIES } from "../lib/finance"
import { useProfile } from "../lib/profileContext"
import CurrencySelect from "./CurrencySelect"

export default function SettingsPage() {
  const { profile, saveProfile } = useProfile()
  const [base, setBase] = useState(profile.base_currency)
  const [home, setHome] = useState(profile.home_currency || "")
  const [income, setIncome] = useState(profile.monthly_income ?? "")
  const [status, setStatus] = useState("")
  const [saving, setSaving] = useState(false)

  async function save(event) {
    event.preventDefault()
    if (
      base !== profile.base_currency &&
      !window.confirm(
        `Show all totals in ${base}? Every transaction will be converted again at the rate on its own date.`
      )
    ) {
      return
    }
    setSaving(true)
    setStatus("")
    const { error } = await saveProfile({
      base_currency: base,
      home_currency: home || null,
      monthly_income: income === "" ? null : Number(income)
    })
    setSaving(false)
    setStatus(error ? error.message : "Saved.")
  }

  return (
    <section className="form-card">
      <h2>Currencies and income</h2>
      <form className="stack-form" onSubmit={save}>
        <label className="labelled-input">
          <span>Base currency (all totals use this)</span>
          <CurrencySelect value={base} onChange={setBase} label="Base currency" />
        </label>
        <label className="labelled-input">
          <span>Home currency (shown as a quick option)</span>
          <select aria-label="Home currency" value={home} onChange={(event) => setHome(event.target.value)}>
            <option value="">None</option>
            {COMMON_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>
        <label className="labelled-input">
          <span>Monthly income or allowance ({base})</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={income}
            onChange={(event) => setIncome(event.target.value)}
          />
        </label>
        <button type="submit" className="button-primary" disabled={saving}>
          {saving ? "Saving..." : "Save"}
        </button>
        {status && <p className={status === "Saved." ? "success" : undefined} role="status">{status}</p>}
      </form>
      <p className="hint fx-credit">
        Exchange rates update daily.{" "}
        <a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">
          Rates By Exchange Rate API
        </a>
      </p>
    </section>
  )
}
