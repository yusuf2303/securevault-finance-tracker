import { useState } from "react"
import { supabase } from "../supabaseClient"
import { TRANSACTION_COLUMNS, categories } from "../lib/finance"
import CurrencySelect from "./CurrencySelect"

// The full add/edit form. `editingId` switches it between insert and update.
export default function TransactionForm({ form, setForm, editingId, onSaved, onCancel, onError }) {
  const [saving, setSaving] = useState(false)

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function saveTransaction(event) {
    event.preventDefault()

    const amount = Number(form.amount)
    const name = form.name.trim()

    if (name === "" || !(amount > 0) || !form.date) {
      return
    }

    onError("")
    setSaving(true)

    const values = {
      name,
      amount,
      currency: form.currency,
      type: form.type,
      category: form.category,
      transaction_date: form.date
    }

    const query = editingId
      ? supabase.from("transactions").update(values).eq("id", editingId)
      : supabase.from("transactions").insert(values)

    const { data, error } = await query.select(TRANSACTION_COLUMNS).single()

    setSaving(false)

    if (error) {
      onError(error.message)
      return
    }

    onSaved(data)
  }

  const isIncome = form.type === "income"

  return (
    <section className={`form-card${editingId ? " form-card-editing" : ""}`}>
      <h2>{editingId ? "Edit Transaction" : "Add Transaction"}</h2>

      <form className="transaction-form" onSubmit={saveTransaction}>
        <select
          aria-label="Type"
          value={form.type}
          onChange={(event) => updateForm("type", event.target.value)}
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>

        <select
          aria-label="Category"
          value={form.category}
          onChange={(event) => updateForm("category", event.target.value)}
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <input
          type="text"
          aria-label="Name"
          maxLength={80}
          placeholder={isIncome ? "Income name" : "Expense name"}
          value={form.name}
          onChange={(event) => updateForm("name", event.target.value)}
        />

        <CurrencySelect value={form.currency} onChange={(value) => updateForm("currency", value)} />

        <input
          type="number"
          aria-label="Amount"
          step="0.01"
          min="0.01"
          inputMode="decimal"
          placeholder={isIncome ? "Enter income amount" : "Enter expense amount"}
          value={form.amount}
          onChange={(event) => updateForm("amount", event.target.value)}
        />

        <input
          type="date"
          aria-label="Date"
          required
          value={form.date}
          onChange={(event) => updateForm("date", event.target.value)}
        />

        <div className="form-actions">
          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : editingId ? "Save Changes" : "Add Transaction"}
          </button>
          {editingId && (
            <button type="button" className="button-secondary" onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </section>
  )
}
