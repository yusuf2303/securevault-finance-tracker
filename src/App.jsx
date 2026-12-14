import { useCallback, useState } from "react"
import Auth from "./Auth"
import { supabase } from "./supabaseClient"
import { useSession } from "./hooks/useSession"
import { useTransactions } from "./hooks/useTransactions"
import SummaryCards from "./components/SummaryCards"
import TransactionForm from "./components/TransactionForm"
import { emptyForm, formFromTransaction } from "./lib/transactionForm"
import TransactionList from "./components/TransactionList"
import QuickAdd from "./components/QuickAdd"
import ReceiptScan from "./components/ReceiptScan"
import RecurringPage from "./components/RecurringPage"
import ImportPage from "./components/ImportPage"
import { categories } from "./lib/finance"

const TABS = [
  { id: "home", label: "Home" },
  { id: "recurring", label: "Recurring" },
  { id: "import", label: "Import" }
]

function App() {
  const { session, loading: authLoading } = useSession()
  const {
    transactions,
    loading: transactionsLoading,
    error: transactionError,
    setError: setTransactionError,
    reload,
    upsertLocal,
    removeLocal
  } = useTransactions(session)

  const [tab, setTab] = useState("home")
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [quickAdd, setQuickAdd] = useState(null)

  const closeQuickAdd = useCallback(() => setQuickAdd(null), [])

  function startEditing(transaction) {
    setEditingId(transaction.id)
    setTransactionError("")
    setForm(formFromTransaction(transaction))
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  function cancelEditing() {
    setEditingId(null)
    setForm(emptyForm())
  }

  function onFormSaved(row) {
    upsertLocal(row)
    cancelEditing()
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

    removeLocal(id)

    if (editingId === id) {
      cancelEditing()
    }
  }

  function onReceiptScanned(result) {
    const foreign = result.currency && result.currency !== "MYR"
    setQuickAdd({
      type: "expense",
      amount: result.total ? String(result.total) : "",
      category: categories.includes(result.category) ? result.category : "Other",
      name: result.merchant || "",
      date: result.date || undefined,
      merchant: result.merchant,
      receipt_path: result.path,
      source: "receipt",
      notice: foreign
        ? `This receipt is in ${result.currency}. Enter the amount in RM for now; currencies are coming soon.`
        : `Check the details, then save.${
            result.scans_left === 0 ? " That was your last free scan today." : ""
          }`
    })
  }

  if (authLoading) {
    return <p className="app-loading">Loading SecureVault...</p>
  }

  if (!session) {
    return <Auth />
  }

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

      <nav className="tab-bar" aria-label="Sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            className={tab === item.id ? "is-active" : ""}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === "home" && (
        <>
          <SummaryCards transactions={transactions} />

          <ReceiptScan
            userId={session.user.id}
            onScanned={onReceiptScanned}
            onManual={(notice) => setQuickAdd({ notice })}
          />

          <TransactionForm
            form={form}
            setForm={setForm}
            editingId={editingId}
            onSaved={onFormSaved}
            onCancel={cancelEditing}
            onError={setTransactionError}
          />

          <TransactionList
            transactions={transactions}
            loading={transactionsLoading}
            error={transactionError}
            editingId={editingId}
            onEdit={startEditing}
            onDelete={deleteTransaction}
          />
        </>
      )}

      {tab === "recurring" && <RecurringPage onTransactionsChanged={reload} />}

      {tab === "import" && <ImportPage transactions={transactions} onImported={reload} />}

      <button
        className="fab"
        aria-label="Quick add transaction"
        onClick={() => setQuickAdd({})}
      >
        +
      </button>

      {quickAdd && (
        <QuickAdd
          initial={quickAdd}
          onClose={closeQuickAdd}
          onSaved={(row) => {
            upsertLocal(row)
            setQuickAdd(null)
          }}
        />
      )}
    </main>
  )
}

export default App
