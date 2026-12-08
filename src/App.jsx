import Auth from "./Auth"
import { supabase } from "./supabaseClient"

import { useEffect, useState } from "react"

const currencyFormatter = new Intl.NumberFormat("en-MY", {
  style: "currency",
  currency: "MYR"
})

const dateFormatter = new Intl.DateTimeFormat("en-MY", {
  day: "numeric",
  month: "short",
  year: "numeric"
})

const categories = ["Food", "Transport", "Bills", "Entertainment", "Salary", "Other"]

const TRANSACTION_COLUMNS = "id, name, amount, type, category, transaction_date, created_at"

function formatMoney(value) {
  // Round to whole sen first so float sums like 0.1 + 0.2 display cleanly
  return currencyFormatter.format(Math.round(value * 100) / 100)
}

// Today's date in the user's own time zone, as YYYY-MM-DD for <input type="date">
function todayISO() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${month}-${day}`
}

function formatDate(isoDate) {
  if (!isoDate) {
    return ""
  }
  const [year, month, day] = isoDate.split("-").map(Number)
  return dateFormatter.format(new Date(year, month - 1, day))
}

// Stored amounts are always positive; expenses are shown as negative numbers
function toDisplayTransaction(row) {
  return {
    ...row,
    amount: row.type === "expense" ? -Number(row.amount) : Number(row.amount)
  }
}

// Newest transaction date first, then most recently created
function compareTransactions(a, b) {
  if (a.transaction_date !== b.transaction_date) {
    return a.transaction_date < b.transaction_date ? 1 : -1
  }
  return a.created_at < b.created_at ? 1 : -1
}

const emptyForm = () => ({
  type: "expense",
  category: "Other",
  name: "",
  amount: "",
  date: todayISO()
})

function App() {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

  const [transactions, setTransactions] = useState([])
  const [transactionsLoading, setTransactionsLoading] = useState(true)
  const [transactionError, setTransactionError] = useState("")

  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setAuthLoading(false)
    })

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setAuthLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) {
      return
    }

    async function loadTransactions() {
      setTransactionsLoading(true)
      setTransactionError("")

      const { data, error } = await supabase
        .from("transactions")
        .select(TRANSACTION_COLUMNS)
        .order("transaction_date", { ascending: false })
        .order("created_at", { ascending: false })

      if (error) {
        setTransactionError(error.message)
      } else {
        setTransactions(data.map(toDisplayTransaction))
      }

      setTransactionsLoading(false)
    }

    loadTransactions()
  }, [session])

  const income = transactions
    .filter((transaction) => transaction.amount > 0)
    .reduce((total, transaction) => total + transaction.amount, 0)

  const expenses = transactions
    .filter((transaction) => transaction.amount < 0)
    .reduce((total, transaction) => total + Math.abs(transaction.amount), 0)

  const balance = income - expenses

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  function startEditing(transaction) {
    setEditingId(transaction.id)
    setTransactionError("")
    setForm({
      type: transaction.type,
      category: transaction.category || "Other",
      name: transaction.name,
      amount: String(Math.abs(transaction.amount)),
      date: transaction.transaction_date || todayISO()
    })
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  function cancelEditing() {
    setEditingId(null)
    setForm(emptyForm())
  }

  async function saveTransaction(event) {
    event.preventDefault()

    const amount = Number(form.amount)
    const name = form.name.trim()

    if (name === "" || !(amount > 0) || !form.date) {
      return
    }

    setTransactionError("")
    setSaving(true)

    const values = {
      name,
      amount,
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
      setTransactionError(error.message)
      return
    }

    const saved = toDisplayTransaction(data)

    setTransactions((current) =>
      [...current.filter((transaction) => transaction.id !== saved.id), saved].sort(
        compareTransactions
      )
    )

    setEditingId(null)
    setForm(emptyForm())
  }

  async function deleteTransaction(id, name) {
    const confirmed = window.confirm(`Delete "${name}"? This can't be undone.`)
    if (!confirmed) {
      return
    }

    setTransactionError("")

    const { error } = await supabase.from("transactions").delete().eq("id", id)

    if (error) {
      setTransactionError(error.message)
      return
    }

    setTransactions((current) => current.filter((transaction) => transaction.id !== id))

    if (editingId === id) {
      cancelEditing()
    }
  }

  if (authLoading) {
    return <p>Loading SecureVault...</p>
  }

  if (!session) {
    return <Auth />
  }

  const isIncome = form.type === "income"

  return (
    <main className="dashboard">
      <div className="dashboard-header">
        <div>
          <h1>SecureVault</h1>
          <p>Your personal finance dashboard</p>
        </div>

        <button
          onClick={async () => {
            await supabase.auth.signOut()
          }}
        >
          Logout
        </button>
      </div>

      <div className="summary-grid">
        <section className="summary-card">
          <h2>Total Balance</h2>
          <p>{formatMoney(balance)}</p>
        </section>

        <section className="summary-card">
          <h2>Income</h2>
          <p>{formatMoney(income)}</p>
        </section>

        <section className="summary-card">
          <h2>Expenses</h2>
          <p>{formatMoney(expenses)}</p>
        </section>
      </div>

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

          <input
            type="number"
            aria-label="Amount"
            step="0.01"
            min="0.01"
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
              <button type="button" className="button-secondary" onClick={cancelEditing}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="transactions-card">
        <h2>Recent Transactions</h2>

        {transactionError && <p role="alert">{transactionError}</p>}

        {transactionsLoading && <p>Loading transactions...</p>}

        <ul>
          {transactions.map((transaction) => (
            <li
              key={transaction.id}
              className={transaction.id === editingId ? "is-editing" : undefined}
            >
              <div className="transaction-info">
                <span className="transaction-name">{transaction.name}</span>
                <span className="transaction-meta">
                  {formatDate(transaction.transaction_date)} · {transaction.category}
                </span>
              </div>

              <span
                className={transaction.amount < 0 ? "amount-negative" : "amount-positive"}
              >
                {formatMoney(transaction.amount)}
              </span>

              <div className="transaction-actions">
                <button
                  className="button-edit"
                  onClick={() => startEditing(transaction)}
                >
                  Edit
                </button>
                <button onClick={() => deleteTransaction(transaction.id, transaction.name)}>
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}

export default App
