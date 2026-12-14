import { useEffect, useRef, useState } from "react"
import { supabase } from "../supabaseClient"
import { TRANSACTION_COLUMNS, categories, todayISO } from "../lib/finance"
import { preferredCurrencies, useProfile } from "../lib/profileContext"
import { enqueue, isNetworkError } from "../lib/offlineQueue"
import CurrencySelect from "./CurrencySelect"

const QUICK_EXPENSE = ["Food", "Groceries", "Transport", "Rent", "Tuition", "Bills", "Subscriptions", "Entertainment", "Remittance", "Other"]
const QUICK_INCOME = ["Allowance", "Salary", "Remittance", "Other"]

// A bottom sheet for the common case: amount, category, today.
export default function QuickAdd({ userId, onSaved, onClose, initial }) {
  const { profile } = useProfile()
  const [currency, setCurrency] = useState(initial?.currency || profile.base_currency)
  const [type, setType] = useState(initial?.type || "expense")
  const [amount, setAmount] = useState(initial?.amount || "")
  const [category, setCategory] = useState(initial?.category || "Food")
  const [note, setNote] = useState(initial?.name || "")
  const [date, setDate] = useState(initial?.date || todayISO())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const amountRef = useRef(null)

  useEffect(() => {
    amountRef.current?.focus()

    function onKey(event) {
      if (event.key === "Escape") {
        onClose()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const chips = type === "income" ? QUICK_INCOME : QUICK_EXPENSE

  function switchType(nextType) {
    setType(nextType)
    const nextChips = nextType === "income" ? QUICK_INCOME : QUICK_EXPENSE
    if (!nextChips.includes(category)) {
      setCategory(nextChips[0])
    }
  }

  async function save(event) {
    event.preventDefault()
    const value = Number(amount)
    if (!(value > 0)) {
      setError("Enter an amount above zero.")
      return
    }

    setSaving(true)
    setError("")

    const row = {
      // Made here so a retry after going offline can't create a duplicate
      id: crypto.randomUUID(),
      name: (note.trim() || category).slice(0, 80),
      amount: value,
      currency,
      type,
      category: categories.includes(category) ? category : "Other",
      transaction_date: date,
      source: initial?.source || "manual",
      merchant: initial?.merchant || null,
      receipt_path: initial?.receipt_path || null
    }

    async function saveOffline() {
      await enqueue(userId, row)
      setSaving(false)
      onSaved({ ...row, created_at: new Date().toISOString() }, { pending: true })
    }

    if (!navigator.onLine) {
      await saveOffline()
      return
    }

    const { data, error } = await supabase
      .from("transactions")
      .insert(row)
      .select(TRANSACTION_COLUMNS)
      .single()

    if (error && isNetworkError(error)) {
      await saveOffline()
      return
    }

    setSaving(false)

    if (error) {
      setError(error.message)
      return
    }

    onSaved(data)
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        className="sheet"
        onSubmit={save}
        onClick={(event) => event.stopPropagation()}
        aria-label="Quick add"
      >
        <div className="sheet-handle" />

        {initial?.notice && <p className="hint">{initial.notice}</p>}

        <div className="segmented">
          <button
            type="button"
            className={type === "expense" ? "is-active" : ""}
            onClick={() => switchType("expense")}
          >
            Expense
          </button>
          <button
            type="button"
            className={type === "income" ? "is-active" : ""}
            onClick={() => switchType("income")}
          >
            Income
          </button>
        </div>

        <div className="currency-row">
          <div className="chips">
            {preferredCurrencies(profile).map((code) => (
              <button
                key={code}
                type="button"
                className={currency === code ? "chip is-active" : "chip"}
                onClick={() => setCurrency(code)}
              >
                {code}
              </button>
            ))}
          </div>
          <CurrencySelect className="currency-more" value={currency} onChange={setCurrency} />
        </div>

        <label className="amount-field">
          <span>{currency}</span>
          <input
            ref={amountRef}
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            placeholder="0.00"
            aria-label="Amount"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>

        <div className="chips" role="radiogroup" aria-label="Category">
          {chips.map((chip) => (
            <button
              key={chip}
              type="button"
              role="radio"
              aria-checked={category === chip}
              className={category === chip ? "chip is-active" : "chip"}
              onClick={() => setCategory(chip)}
            >
              {chip}
            </button>
          ))}
        </div>

        <div className="sheet-row">
          <input
            type="text"
            maxLength={80}
            placeholder="Note (optional)"
            aria-label="Note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <input
            type="date"
            aria-label="Date"
            required
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>

        {error && <p role="alert">{error}</p>}

        <button type="submit" className="button-primary" disabled={saving}>
          {saving ? "Saving..." : "Save"}
        </button>
      </form>
    </div>
  )
}
