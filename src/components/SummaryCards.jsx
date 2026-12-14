import { formatMonth, formatMoney, monthKey } from "../lib/finance"
import { useProfile } from "../lib/profileContext"

// Balance is all-time; income and expenses are for the picked month
export default function SummaryCards({ transactions, month }) {
  const { profile } = useProfile()
  const base = profile.base_currency

  const converted = transactions.filter((transaction) => transaction.base !== null)
  const pending = transactions.length - converted.length

  const inMonth = converted.filter(
    (transaction) => !month || monthKey(transaction.transaction_date) === month
  )
  const balance = converted.reduce((total, transaction) => total + transaction.base, 0)
  const monthName = month ? formatMonth(month).split(" ")[0] : ""

  const income = inMonth
    .filter((transaction) => transaction.base > 0)
    .reduce((total, transaction) => total + transaction.base, 0)

  const expenses = inMonth
    .filter((transaction) => transaction.base < 0)
    .reduce((total, transaction) => total + Math.abs(transaction.base), 0)

  return (
    <>
      <div className="summary-grid">
        <section className="summary-card">
          <h2>Total Balance</h2>
          <p>{formatMoney(balance, base)}</p>
        </section>

        <section className="summary-card">
          <h2>Income{monthName && ` · ${monthName}`}</h2>
          <p>{formatMoney(income, base)}</p>
        </section>

        <section className="summary-card">
          <h2>Expenses{monthName && ` · ${monthName}`}</h2>
          <p>{formatMoney(expenses, base)}</p>
        </section>
      </div>
      {pending > 0 && (
        <p className="hint">
          {pending} transaction{pending === 1 ? " is" : "s are"} waiting for today's exchange
          rate and will be added to these totals shortly.
        </p>
      )}
    </>
  )
}
