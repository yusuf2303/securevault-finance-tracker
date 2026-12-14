import { formatMoney } from "../lib/finance"

export default function SummaryCards({ transactions }) {
  const income = transactions
    .filter((transaction) => transaction.amount > 0)
    .reduce((total, transaction) => total + transaction.amount, 0)

  const expenses = transactions
    .filter((transaction) => transaction.amount < 0)
    .reduce((total, transaction) => total + Math.abs(transaction.amount), 0)

  return (
    <div className="summary-grid">
      <section className="summary-card">
        <h2>Total Balance</h2>
        <p>{formatMoney(income - expenses)}</p>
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
  )
}
