import { useCallback, useEffect, useMemo, useState } from "react"
import Auth from "./Auth"
import BrandMark from "./components/BrandMark"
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
import StreaksPage from "./components/StreaksPage"
import BudgetAlerts from "./components/BudgetAlerts"
import MonthPicker from "./components/MonthPicker"
import SettingsPage from "./components/SettingsPage"
import DataControls from "./components/DataControls"
import ReminderSettings from "./components/ReminderSettings"
import TwoFactor from "./components/TwoFactor"
import InstallApp from "./components/InstallApp"
import MfaChallenge from "./components/MfaChallenge"
import { clearOfflineData } from "./lib/offlineQueue"
import { navigate, onLinkClick } from "./lib/router"
import { useBudgets } from "./hooks/useBudgets"
import { useProfileData } from "./hooks/useProfileData"
import { ProfileContext } from "./lib/profileContext"
import { budgetStatus } from "./lib/insights"
import { categories, monthKey, todayISO } from "./lib/finance"

const TABS = [
  { id: "home", label: "Home", icon: "🏠" },
  { id: "streaks", label: "Streaks", icon: "🔥" },
  { id: "insights", label: "Insights", icon: "📊" },
  { id: "budgets", label: "Budgets", icon: "🎯" },
  { id: "recurring", label: "Recurring", icon: "🔁" },
  { id: "more", label: "More", icon: "⚙️" }
]

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}

function App() {
  const { session: authSession, loading: authLoading, needsMfa } = useSession()
  // Data loads only once any second-factor step is done
  const session = needsMfa ? null : authSession
  const {
    transactions,
    loading: transactionsLoading,
    error: transactionError,
    setError: setTransactionError,
    reload,
    upsertLocal,
    removeLocal,
    offline
  } = useTransactions(session)
  const { profile, saveProfile } = useProfileData(session, reload)
  const { budgets, reload: reloadBudgets } = useBudgets(session)
  const profileValue = useMemo(() => ({ profile, saveProfile }), [profile, saveProfile])
  // Budgets and alerts always follow the current month; Home and Insights
  // follow the month picked in the month picker.
  const currentMonth = monthKey(todayISO())
  const [month, setMonth] = useState(currentMonth)
  const statuses = useMemo(
    () => budgetStatus(budgets, transactions, currentMonth),
    [budgets, transactions, currentMonth]
  )
  const monthTransactions = useMemo(
    () => transactions.filter((transaction) => monthKey(transaction.transaction_date) === month),
    [transactions, month]
  )
  const monthPicker = (
    <MonthPicker month={month} currentMonth={currentMonth} onChange={setMonth} />
  )

  const [tab, setTab] = useState("home")
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [quickAdd, setQuickAdd] = useState(null)

  const closeQuickAdd = useCallback(() => setQuickAdd(null), [])

  // Reminder notifications open /?add=1 straight into quick add
  useEffect(() => {
    if (!session) {
      return
    }
    const params = new URLSearchParams(window.location.search)
    if (params.get("add") === "1") {
      navigate("/")
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQuickAdd({})
    } else if (params.get("tab") === "streaks") {
      // Streak reminders open the Streaks tab
      navigate("/")
      setTab("streaks")
    }
  }, [session])

  async function logout() {
    const userId = session?.user?.id
    await supabase.auth.signOut()
    if (userId) {
      // Don't leave a cached copy of their transactions on a shared device
      await clearOfflineData(userId).catch(() => {})
    }
  }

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

  if (authSession && needsMfa) {
    return <MfaChallenge onVerified={() => {}} />
  }

  if (!session) {
    return <Auth />
  }

  return (
    <ProfileContext.Provider value={profileValue}>
    <main className="dashboard">
      <header className="dashboard-header">
        <div className="brand">
          <BrandMark />
          <div>
            <h1>SecureVault</h1>
            <p>
              {greeting()}, {session.user.email?.split("@")[0]} 👋
            </p>
          </div>
        </div>

        <button className="button-logout" onClick={logout}>
          Log out
        </button>
      </header>

      {offline && (
        <p className="offline-banner" role="status">
          You're offline. You can still add transactions; they'll sync when you're back online.
        </p>
      )}

      <nav className="tab-bar" aria-label="Sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            className={tab === item.id ? "is-active" : ""}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => setTab(item.id)}
          >
            <span className="tab-icon" aria-hidden="true">
              {item.icon}
            </span>
            {item.label}
          </button>
        ))}
      </nav>

      {tab === "home" && (
        <>
          {monthPicker}

          <SummaryCards transactions={transactions} month={month} />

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
            transactions={monthTransactions}
            month={month}
            loading={transactionsLoading}
            error={transactionError}
            editingId={editingId}
            onEdit={startEditing}
            onDelete={deleteTransaction}
          />
        </>
      )}

      {tab === "streaks" && <StreaksPage onGoToGoals={() => setTab("budgets")} />}

      {tab === "recurring" && <RecurringPage onTransactionsChanged={reload} />}

      {tab === "insights" && (
        <>
          {monthPicker}
          <InsightsPage transactions={transactions} month={month} currentMonth={currentMonth} />
        </>
      )}

      {tab === "budgets" && (
        <BudgetsPage month={currentMonth} statuses={statuses} onBudgetsChanged={reloadBudgets} />
      )}

      {tab === "more" && (
        <>
          <SettingsPage
            key={`${profile.base_currency}-${profile.home_currency}-${profile.monthly_income}`}
          />
          <ImportPage transactions={transactions} onImported={reload} />
          <InstallApp />
          <h2 className="section-heading">Privacy and security</h2>
          <ReminderSettings userId={session.user.id} />
          <TwoFactor />
          <DataControls userId={session.user.id} email={session.user.email} />
          <p className="hint privacy-link">
            <a href="/privacy" onClick={(event) => onLinkClick(event, "/privacy")}>
              What SecureVault stores and why
            </a>
          </p>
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
          userId={session.user.id}
          onClose={closeQuickAdd}
          onSaved={(row, options) => {
            upsertLocal(row, options)
            setQuickAdd(null)
          }}
        />
      )}
    </main>
    </ProfileContext.Provider>
  )
}

export default App
