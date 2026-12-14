import { formatMoney } from "../lib/finance"
import { useProfile } from "../lib/profileContext"

export default function SummaryCards({ transactions }) {
  const { profile } = useProfile()
  const base = profile.base_currency

  const converted = transactions.filter((transaction) => transaction.base !== null)
  const pending = transactions.length - converted.length

  const income = converted
    .filter((transaction) => transaction.base > 0)
    .reduce((total, transaction) => total + transaction.base, 0)

  const expenses = converted
    .filter((transaction) => transaction.base < 0)
    .reduce((total, transaction) => total + Math.abs(transaction.base), 0)

  return (
    <>
      <div className="summary-grid">
        <section className="summary-card">
          <h2>Total Balance</h2>
          <p>{formatMoney(income - expenses, base)}</p>
        </section>

        <section className="summary-card">
          <h2>Income</h2>
          <p>{formatMoney(income, base)}</p>
        </section>

        <section className="summary-card">
          <h2>Expenses</h2>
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
