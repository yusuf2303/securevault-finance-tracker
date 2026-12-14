import { useCallback, useEffect, useState } from "react"
import { supabase } from "../supabaseClient"
import { categories, formatDate, formatMoney, nextRecurringDate, todayISO } from "../lib/finance"
import { useProfile } from "../lib/profileContext"
import CurrencySelect from "./CurrencySelect"

const RULE_COLUMNS =
  "id, name, amount, currency, type, category, frequency, start_date, next_run_date, end_date, active"

const FREQUENCY_LABELS = { weekly: "Every week", monthly: "Every month", yearly: "Every year" }

const emptyRule = (currency = "MYR") => ({
  name: "",
  amount: "",
  currency,
  type: "expense",
  category: "Rent",
  frequency: "monthly",
  start_date: todayISO(),
  end_date: ""
})

// Rent, subscriptions and allowance: set once, created automatically each period.
export default function RecurringPage({ onTransactionsChanged }) {
  const { profile } = useProfile()
  const [rules, setRules] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [form, setForm] = useState(() => emptyRule(profile.base_currency))
  const [saving, setSaving] = useState(false)

  const loadRules = useCallback(async () => {
    const { data, error } = await supabase
      .from("recurring_transactions")
      .select(RULE_COLUMNS)
      .order("next_run_date")
    if (error) {
      setError(error.message)
    } else {
      setRules(data)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    // Loading from Supabase is the external system this effect syncs with
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadRules()
  }, [loadRules])

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  // Creates any transactions that are already due (e.g. a rule starting today)
  async function catchUp() {
    const { data, error } = await supabase.rpc("run_my_recurring_transactions")
    if (error) {
      setError(error.message)
      return
    }
    if (data > 0) {
      onTransactionsChanged()
    }
  }

  async function addRule(event) {
    event.preventDefault()
    const amount = Number(form.amount)
    const name = form.name.trim()
    if (!name || !(amount > 0) || !form.start_date) {
      setError("Give the rule a name, an amount above zero and a start date.")
      return
    }

    setSaving(true)
    setError("")

    const { error } = await supabase.from("recurring_transactions").insert({
      name,
      amount,
      currency: form.currency,
      type: form.type,
      category: form.category,
      frequency: form.frequency,
      start_date: form.start_date,
      next_run_date: form.start_date,
      end_date: form.end_date || null
    })

    setSaving(false)

    if (error) {
      setError(error.message)
      return
    }

    setForm(emptyRule(profile.base_currency))
    await catchUp()
    loadRules()
  }

  async function toggleRule(rule) {
    const changes = { active: !rule.active }

    // Resuming skips the dates that passed while paused instead of back-filling them
    if (!rule.active) {
      const today = todayISO()
      let next = rule.next_run_date
      while (next < today) {
        next = nextRecurringDate(rule.start_date, rule.frequency, next)
      }
      changes.next_run_date = next
    }

    const { error } = await supabase
      .from("recurring_transactions")
      .update(changes)
      .eq("id", rule.id)
    if (error) {
      setError(error.message)
      return
    }
    if (!rule.active) {
      await catchUp()
    }
    loadRules()
  }

  async function deleteRule(rule) {
    const confirmed = window.confirm(
      `Stop "${rule.name}"? Transactions it already created are kept.`
    )
    if (!confirmed) {
      return
    }
    const { error } = await supabase.from("recurring_transactions").delete().eq("id", rule.id)
    if (error) {
      setError(error.message)
      return
    }
    setRules((current) => current.filter((item) => item.id !== rule.id))
  }

  return (
    <>
      <section className="form-card">
        <h2>New recurring transaction</h2>
        <p className="hint">
          Rent, phone plan, Netflix, monthly allowance from home. SecureVault adds it for you on
          each due date.
        </p>

        <form className="stack-form" onSubmit={addRule}>
          <div className="segmented">
            <button
              type="button"
              className={form.type === "expense" ? "is-active" : ""}
              onClick={() => update("type", "expense")}
            >
              Expense
            </button>
            <button
              type="button"
              className={form.type === "income" ? "is-active" : ""}
              onClick={() => update("type", "income")}
            >
              Income
            </button>
          </div>

          <input
            type="text"
            maxLength={80}
            placeholder={form.type === "income" ? "e.g. Allowance from home" : "e.g. Room rent"}
            aria-label="Name"
            value={form.name}
            onChange={(event) => update("name", event.target.value)}
          />

          <div className="field-row amount-row">
            <CurrencySelect value={form.currency} onChange={(value) => update("currency", value)} />
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              placeholder="Amount"
              aria-label="Amount"
              value={form.amount}
              onChange={(event) => update("amount", event.target.value)}
            />
          </div>

          <div className="field-row">
            <select
              aria-label="Category"
              value={form.category}
              onChange={(event) => update("category", event.target.value)}
            >
              {categories.map((cat) => (
                <option key={cat}>{cat}</option>
              ))}
            </select>
            <select
              aria-label="Repeats"
              value={form.frequency}
              onChange={(event) => update("frequency", event.target.value)}
            >
              {Object.entries(FREQUENCY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="field-row">
            <label className="labelled-input">
              <span>First date</span>
              <input
                type="date"
                required
                value={form.start_date}
                onChange={(event) => update("start_date", event.target.value)}
              />
            </label>
            <label className="labelled-input">
              <span>Ends (optional)</span>
              <input
                type="date"
                min={form.start_date}
                value={form.end_date}
                onChange={(event) => update("end_date", event.target.value)}
              />
            </label>
          </div>

          <button type="submit" className="button-primary" disabled={saving}>
            {saving ? "Saving..." : "Add recurring"}
          </button>
        </form>
      </section>

      <section className="transactions-card">
        <h2>Your recurring transactions</h2>
        {error && <p role="alert">{error}</p>}
        {loading && <p>Loading...</p>}
        {!loading && rules.length === 0 && (
          <p className="empty-state">Nothing recurring yet.</p>
        )}

        <ul>
          {rules.map((rule) => (
            <li key={rule.id} className={rule.active ? undefined : "is-paused"}>
              <div className="transaction-info">
                <span className="transaction-name">{rule.name}</span>
                <span className="transaction-meta">
                  {FREQUENCY_LABELS[rule.frequency]} · {rule.category} ·{" "}
                  {rule.active ? `next ${formatDate(rule.next_run_date)}` : "paused"}
                </span>
              </div>
              <span className={rule.type === "expense" ? "amount-negative" : "amount-positive"}>
                {formatMoney(rule.type === "expense" ? -rule.amount : Number(rule.amount), rule.currency)}
              </span>
              <div className="transaction-actions">
                <button className="button-edit" onClick={() => toggleRule(rule)}>
                  {rule.active ? "Pause" : "Resume"}
                </button>
                <button onClick={() => deleteRule(rule)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
