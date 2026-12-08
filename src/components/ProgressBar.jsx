export default function ProgressBar({ ratio, level = "ok", label }) {
  const percent = Math.max(0, Math.min(100, Math.round(ratio * 100)))
  return (
    <div
      className={`progress progress-${level}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <div className="progress-fill" style={{ width: `${percent}%` }} />
    </div>
  )
}
