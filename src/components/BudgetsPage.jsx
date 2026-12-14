import { useState } from "react"
import { supabase } from "../supabaseClient"
import { categories, formatMonth, formatMoney } from "../lib/finance"
import { useProfile } from "../lib/profileContext"
import ProgressBar from "./ProgressBar"
import SavingsGoals from "./SavingsGoals"

const EXPENSE_CATEGORIES = categories.filter(
  (category) => !["Allowance", "Salary"].includes(category)
)

export default function BudgetsPage({ month, statuses, onBudgetsChanged }) {
  const { profile } = useProfile()
  const base = profile.base_currency
  const [category, setCategory] = useState("Food")
  const [amount, setAmount] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  const budgeted = new Set(statuses.map((status) => status.category))
  const totalLimit = statuses.reduce((total, status) => total + status.limit, 0)
  const totalSpent = statuses.reduce((total, status) => total + status.spent, 0)

  async function saveBudget(event) {
    event.preventDefault()
    const value = Number(amount)
    if (!(value > 0)) {
      setError("Enter a monthly amount above zero.")
      return
    }
    setSaving(true)
    setError("")

    // Setting a budget applies from this month on
    const { error } = await supabase
      .from("budgets")
      .upsert({ category, amount: value, month }, { onConflict: "user_id,category,month" })

    setSaving(false)
    if (error) {
      setError(error.message)
      return
    }
    setAmount("")
    onBudgetsChanged()
  }

  function editBudget(status) {
    setCategory(status.category)
    setAmount(String(status.limit))
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  async function removeBudget(status) {
    const confirmed = window.confirm(`Remove your ${status.category} budget?`)
    if (!confirmed) {
      return
    }
    // Budgets carry over from earlier months, so remove every month's entry
    const { error } = await supabase.from("budgets").delete().eq("category", status.category)
    if (error) {
      setError(error.message)
      return
    }
    onBudgetsChanged()
  }

  return (
    <>
      <section className="form-card">
        <h2>Monthly budgets</h2>
        <p className="hint">
          Set a limit per category. It repeats every month until you change it, and you'll see an
          alert at 80% and 100%.
        </p>

        <form className="stack-form" onSubmit={saveBudget}>
          <div className="field-row">
            <select
              aria-label="Category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                  {budgeted.has(cat) ? " (set)" : ""}
                </option>
              ))}
            </select>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              aria-label={`Monthly limit in ${base}`}
              placeholder={`Limit per month (${base})`}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </div>
          <button type="submit" className="button-primary" disabled={saving}>
            {saving ? "Saving..." : budgeted.has(category) ? "Update budget" : "Set budget"}
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
      </section>

      <section className="transactions-card">
        <h2>{formatMonth(month)}</h2>
        {statuses.length === 0 ? (
          <p className="empty-state">No budgets yet. Start with Food or Rent.</p>
        ) : (
          <>
            <p className="hint">
              {formatMoney(totalSpent, base)} spent of {formatMoney(totalLimit, base)} budgeted
            </p>
            <ul className="budget-list">
              {statuses.map((status) => (
                <li key={status.category}>
                  <div className="budget-row">
                    <span className="transaction-name">{status.category}</span>
                    <span className={`budget-figure budget-${status.level}`}>
                      {formatMoney(status.spent, base)} / {formatMoney(status.limit, base)}
                    </span>
                  </div>
                  <ProgressBar
                    ratio={status.ratio}
                    level={status.level}
                    label={`${status.category} budget used`}
                  />
                  <div className="budget-actions">
                    <span className="transaction-meta">
                      {status.ratio >= 1
                        ? `${formatMoney(status.spent - status.limit, base)} over`
                        : `${formatMoney(status.limit - status.spent, base)} left`}
                    </span>
                    <button type="button" className="link-button" onClick={() => editBudget(status)}>
                      Change
                    </button>
                    <button type="button" className="link-button" onClick={() => removeBudget(status)}>
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <SavingsGoals />
    </>
  )
}
