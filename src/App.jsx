import { useCallback, useMemo, useState } from "react"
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
import InsightsPage from "./components/InsightsPage"
import BudgetsPage from "./components/BudgetsPage"
import BudgetAlerts from "./components/BudgetAlerts"
import SettingsPage from "./components/SettingsPage"
import { useBudgets } from "./hooks/useBudgets"
import { useProfileData } from "./hooks/useProfileData"
import { ProfileContext } from "./lib/profileContext"
import { budgetStatus } from "./lib/insights"
import { categories, monthKey, todayISO } from "./lib/finance"

const TABS = [
  { id: "home", label: "Home" },
  { id: "insights", label: "Insights" },
  { id: "budgets", label: "Budgets" },
  { id: "recurring", label: "Recurring" },
  { id: "more", label: "More" }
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
  const { profile, saveProfile } = useProfileData(session, reload)
  const { budgets, reload: reloadBudgets } = useBudgets(session)
  const profileValue = useMemo(() => ({ profile, saveProfile }), [profile, saveProfile])
  const month = monthKey(todayISO())
  const statuses = useMemo(
    () => budgetStatus(budgets, transactions, month),
    [budgets, transactions, month]
  )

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
    setForm(emptyForm(profile.base_currency))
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
    setQuickAdd({
      currency: result.currency && /^[A-Z]{3}$/.test(result.currency) ? result.currency : undefined,
      type: "expense",
      amount: result.total ? String(result.total) : "",
      category: categories.includes(result.category) ? result.category : "Other",
      name: result.merchant || "",
      date: result.date || undefined,
      merchant: result.merchant,
      receipt_path: result.path,
      source: "receipt",
      notice: `Check the details, then save.${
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
    <ProfileContext.Provider value={profileValue}>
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

          <BudgetAlerts statuses={statuses} onOpenBudgets={() => setTab("budgets")} />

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

      {tab === "insights" && <InsightsPage transactions={transactions} month={month} />}

      {tab === "budgets" && (
        <BudgetsPage month={month} statuses={statuses} onBudgetsChanged={reloadBudgets} />
      )}

      {tab === "more" && (
        <>
          <SettingsPage
            key={`${profile.base_currency}-${profile.home_currency}-${profile.monthly_income}`}
          />
          <ImportPage transactions={transactions} onImported={reload} />
        </>
      )}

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
    </ProfileContext.Provider>
  )
}

export default App
