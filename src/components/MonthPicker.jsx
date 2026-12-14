import { formatMonth, shiftMonth } from "../lib/finance"

// ‹ December 2026 › — steps through months, never past the current one
export default function MonthPicker({ month, currentMonth, onChange }) {
  const atCurrent = month >= currentMonth

  return (
    <div className="month-picker" role="group" aria-label="Month">
      <button
        type="button"
        className="month-step"
        aria-label={`Previous month, ${formatMonth(shiftMonth(month, -1))}`}
        onClick={() => onChange(shiftMonth(month, -1))}
      >
        ‹
      </button>

      <input
        type="month"
        aria-label="Choose month"
        value={month}
        max={currentMonth}
        onChange={(event) => event.target.value && onChange(event.target.value)}
      />

      <button
        type="button"
        className="month-step"
        aria-label={`Next month, ${formatMonth(shiftMonth(month, 1))}`}
        disabled={atCurrent}
        onClick={() => onChange(shiftMonth(month, 1))}
      >
        ›
      </button>

      {!atCurrent && (
        <button type="button" className="link-button" onClick={() => onChange(currentMonth)}>
          Back to this month
        </button>
      )}
    </div>
  )
}
