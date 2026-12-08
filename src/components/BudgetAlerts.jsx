import { formatMoney } from "../lib/finance"
import { useProfile } from "../lib/profileContext"

// Banners for categories at 80% or more of this month's budget
export default function BudgetAlerts({ statuses, onOpenBudgets }) {
  const { profile } = useProfile()
  const alerts = statuses.filter((status) => status.level !== "ok")
  if (alerts.length === 0) {
    return null
  }

  return (
    <div className="alerts" role="status">
      {alerts.map((status) => (
        <button
          key={status.category}
          type="button"
          className={`alert alert-${status.level}`}
          onClick={onOpenBudgets}
        >
          <strong>
            {status.level === "over"
              ? `${status.category} budget used up`
              : `${status.category} at ${Math.floor(status.ratio * 100)}%`}
          </strong>
          <span>
            {formatMoney(status.spent, profile.base_currency)} of{" "}
            {formatMoney(status.limit, profile.base_currency)}
            {status.level === "over" && status.spent > status.limit
              ? ` · ${formatMoney(status.spent - status.limit, profile.base_currency)} over`
              : ""}
          </span>
        </button>
      ))}
    </div>
  )
}
