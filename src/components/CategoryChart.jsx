import { formatMoney } from "../lib/finance"

function percent(value) {
  return `${Math.round(value * 100)}%`
}

// Spending by category for one month, as a sorted horizontal bar chart.
// Every bar carries its own text label and value, so the chart reads the
// same as a table for screen readers and without colour.
export default function CategoryChart({ byCategory, total, currency }) {
  const rows = Object.entries(byCategory)
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1])

  if (rows.length === 0) {
    return <p className="empty-state">No spending this month.</p>
  }

  const largest = rows[0][1]

  return (
    <table className="category-chart">
      <caption className="visually-hidden">Spending by category</caption>
      <thead className="visually-hidden">
        <tr>
          <th scope="col">Category</th>
          <th scope="col">Spent</th>
          <th scope="col">Share of spending</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([category, amount]) => {
          const share = total > 0 ? amount / total : 0
          const label = `${category}: ${formatMoney(amount, currency)}, ${percent(share)} of spending`
          return (
            <tr key={category} title={label}>
              <th scope="row">{category}</th>
              <td className="category-bar-cell">
                <span className="category-track">
                  <span
                    className="category-bar"
                    style={{ width: `${Math.max((amount / largest) * 100, 1)}%` }}
                  />
                </span>
                <span className="category-value">{formatMoney(amount, currency)}</span>
              </td>
              <td className="category-share">{percent(share)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
