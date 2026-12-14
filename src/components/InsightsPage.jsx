import { useMemo } from "react"
import { formatDate, formatMonth, formatMoney, shiftMonth } from "../lib/finance"
import { forecast, monthlySummary } from "../lib/insights"
import { useProfile } from "../lib/profileContext"
import AiChat from "./AiChat"

function percent(value) {
  return `${Math.round(value * 100)}%`
}

export default function InsightsPage({ transactions, month }) {
  const { profile } = useProfile()
  const base = profile.base_currency
  const summary = useMemo(() => monthlySummary(transactions, month), [transactions, month])
  const outlook = useMemo(() => forecast(transactions), [transactions])
  const money = (value) => formatMoney(value, base)

  return (
    <>
      <section className="form-card insight-card">
        <h2>Forecast</h2>
        {outlook.status === "empty" && <p className="hint">Add a few transactions to see a forecast.</p>}
        {outlook.status === "too-early" && (
          <p className="hint">
            Keep adding transactions for {outlook.daysNeeded} more day
            {outlook.daysNeeded === 1 ? "" : "s"} and the forecast will appear here.
          </p>
        )}
        {outlook.status === "negative" && (
          <p className="forecast forecast-bad">
            You're {money(-outlook.balance)} below zero. Spending is about {money(outlook.dailySpend)} a day.
          </p>
        )}
        {outlook.status === "no-spending" && (
          <p className="forecast">No spending in the last 30 days. Your balance is {money(outlook.balance)}.</p>
        )}
        {outlook.status === "ok" && (
          <>
            <p className={`forecast ${outlook.daysLeft < 14 ? "forecast-bad" : ""}`}>
              At this pace you'll run out of money on <strong>{formatDate(outlook.runOutDate)}</strong>.
            </p>
            <p className="hint">
              You have {money(outlook.balance)} and spend about {money(outlook.dailySpend)} a day
              (last 30 days). That lasts {outlook.daysLeft} day{outlook.daysLeft === 1 ? "" : "s"}, not counting
              money still to come in.
            </p>
          </>
        )}
      </section>

      <section className="transactions-card insight-card">
        <h2>{formatMonth(month)}</h2>
        <div className="summary-pair">
          <div>
            <span className="transaction-meta">Spent</span>
            <strong>{money(summary.current.expense)}</strong>
          </div>
          <div>
            <span className="transaction-meta">Received</span>
            <strong>{money(summary.current.income)}</strong>
          </div>
        </div>

        {summary.hasPrevious && (
          <p className="hint">
            {summary.expenseChange === 0
              ? `Same spending as ${formatMonth(shiftMonth(month, -1))}.`
              : `${money(Math.abs(summary.expenseChange))} ${
                  summary.expenseChange > 0 ? "more" : "less"
                } than ${formatMonth(shiftMonth(month, -1))} so far.`}
            {summary.biggestChange &&
              ` Biggest change: ${summary.biggestChange.category} (${
                summary.biggestChange.change > 0 ? "+" : "−"
              }${money(Math.abs(summary.biggestChange.change))}).`}
          </p>
        )}

        {summary.topCategories.length > 0 ? (
          <ul className="top-categories">
            {summary.topCategories.map((item) => (
              <li key={item.category}>
                <span>{item.category}</span>
                <span className="bar" style={{ "--share": percent(item.share) }} />
                <span>
                  {money(item.amount)} · {percent(item.share)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty-state">No spending yet this month.</p>
        )}
      </section>

      <AiChat />
    </>
  )
}
