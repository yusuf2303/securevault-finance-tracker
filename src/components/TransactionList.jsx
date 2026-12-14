import { formatDate, formatMonth, formatMoney } from "../lib/finance"
import { useProfile } from "../lib/profileContext"

const SOURCE_LABELS = {
  recurring: "Recurring",
  import: "Imported",
  receipt: "Receipt"
}

export default function TransactionList({
  transactions,
  month,
  loading,
  error,
  editingId,
  onEdit,
  onDelete
}) {
  const { profile } = useProfile()
  const base = profile.base_currency

  return (
    <section className="transactions-card">
      <h2>{month ? `Transactions · ${formatMonth(month)}` : "Recent Transactions"}</h2>

      {error && <p role="alert">{error}</p>}

      {loading && <p>Loading transactions...</p>}

      {!loading && transactions.length === 0 && (
        <p className="empty-state">{month
            ? `No transactions in ${formatMonth(month)}. Tap + to add one.`
            : "No transactions yet. Tap + to add your first one."}
        </p>
      )}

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
                {transaction.pending && <span className="source-badge warn">Waiting to sync</span>}
                {SOURCE_LABELS[transaction.source] && (
                  <span className="source-badge">{SOURCE_LABELS[transaction.source]}</span>
                )}
              </span>
            </div>

            <span className={transaction.amount < 0 ? "amount-negative" : "amount-positive"}>
              {formatMoney(transaction.amount, transaction.currency)}
              {transaction.currency !== base && transaction.base !== null && (
                <span className="converted">≈ {formatMoney(transaction.base, base)}</span>
              )}
            </span>

            <div className="transaction-actions">
              {!transaction.pending && (
                <>
                  <button className="button-edit" onClick={() => onEdit(transaction)}>
                    Edit
                  </button>
                  <button onClick={() => onDelete(transaction.id, transaction.name)}>Delete</button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
