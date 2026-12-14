import { useState } from "react"
import { supabase } from "../supabaseClient"
import { clearOfflineData } from "../lib/offlineQueue"

const TABLES = [
  ["transactions", "transactions"],
  ["recurring_transactions", "recurring"],
  ["budgets", "budgets"],
  ["savings_goals", "savings_goals"],
  ["profiles", "profile"],
  ["ai_usage", "ai_usage"]
]

function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function toCsv(rows) {
  if (rows.length === 0) {
    return ""
  }
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  const cell = (value) => {
    if (value === null || value === undefined) {
      return ""
    }
    const text = typeof value === "object" ? JSON.stringify(value) : String(value)
    // Quote, and stop spreadsheet apps treating text as a formula
    const safe = /^[=+\-@]/.test(text) ? `'${text}` : text
    return `"${safe.replace(/"/g, '""')}"`
  }
  return [columns.join(","), ...rows.map((row) => columns.map((col) => cell(row[col])).join(","))].join(
    "\n"
  )
}

async function fetchAll() {
  const result = {}
  for (const [table, key] of TABLES) {
    const rows = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(table).select("*").range(from, from + 999)
      if (error) {
        throw error
      }
      rows.push(...data)
      if (data.length < 1000) {
        break
      }
    }
    result[key] = rows
  }
  return result
}

export default function DataControls({ userId, email }) {
  const [busy, setBusy] = useState("")
  const [message, setMessage] = useState("")
  const [confirmText, setConfirmText] = useState("")
  const [showDelete, setShowDelete] = useState(false)

  const stamp = new Date().toISOString().slice(0, 10)

  async function exportJson() {
    setBusy("json")
    setMessage("")
    try {
      const data = await fetchAll()
      const payload = { exported_at: new Date().toISOString(), account: { id: userId, email }, ...data }
      download(`securevault-${stamp}.json`, JSON.stringify(payload, null, 2), "application/json")
    } catch (error) {
      setMessage(error.message)
    }
    setBusy("")
  }

  async function exportCsv() {
    setBusy("csv")
    setMessage("")
    try {
      const data = await fetchAll()
      for (const [key, rows] of Object.entries(data)) {
        if (rows.length) {
          download(`securevault-${key}-${stamp}.csv`, toCsv(rows), "text/csv")
        }
      }
    } catch (error) {
      setMessage(error.message)
    }
    setBusy("")
  }

  async function deleteAccount() {
    setBusy("delete")
    setMessage("")
    const { error } = await supabase.functions.invoke("delete-account", { body: { confirm: "DELETE" } })
    if (error) {
      setBusy("")
      setMessage("Couldn't delete your account. Please try again or contact us.")
      return
    }
    await clearOfflineData(userId).catch(() => {})
    await supabase.auth.signOut()
    window.location.replace("/")
  }

  return (
    <section className="form-card settings-block">
      <h2>Your data</h2>
      <p className="hint">
        Download everything SecureVault stores about you. CSV gives one file per table, which opens in
        Excel or Google Sheets.
      </p>
      <div className="form-actions">
        <button type="button" className="button-primary" disabled={Boolean(busy)} onClick={exportJson}>
          {busy === "json" ? "Preparing..." : "Export JSON"}
        </button>
        <button type="button" className="button-secondary" disabled={Boolean(busy)} onClick={exportCsv}>
          {busy === "csv" ? "Preparing..." : "Export CSV"}
        </button>
      </div>

      <div className="danger-zone">
        {!showDelete ? (
          <button type="button" className="link-button danger" onClick={() => setShowDelete(true)}>
            Delete my account and data
          </button>
        ) : (
          <div className="stack-form">
            <p className="hint">
              This permanently deletes your account, all transactions, recurring rules, budgets, goals,
              receipt photos and reminder devices. It can't be undone. Export first if you want a copy.
            </p>
            <label className="labelled-input">
              <span>Type DELETE to confirm</span>
              <input
                type="text"
                autoComplete="off"
                value={confirmText}
                onChange={(event) => setConfirmText(event.target.value)}
              />
            </label>
            <div className="form-actions">
              <button
                type="button"
                className="button-danger"
                disabled={confirmText !== "DELETE" || Boolean(busy)}
                onClick={deleteAccount}
              >
                {busy === "delete" ? "Deleting..." : "Delete forever"}
              </button>
              <button
                type="button"
                className="button-secondary"
                onClick={() => {
                  setShowDelete(false)
                  setConfirmText("")
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
      {message && <p role="alert">{message}</p>}
    </section>
  )
}
