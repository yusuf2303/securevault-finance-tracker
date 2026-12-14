import { COMMON_CURRENCIES } from "../lib/finance"
import { preferredCurrencies, useProfile } from "../lib/profileContext"

// Preferred currencies first, then the common list
export default function CurrencySelect({ value, onChange, className, label = "Currency" }) {
  const { profile } = useProfile()
  const preferred = preferredCurrencies(profile)
  const rest = COMMON_CURRENCIES.filter((code) => !preferred.includes(code))
  const extra = value && !preferred.includes(value) && !rest.includes(value) ? [value] : []

  return (
    <select
      aria-label={label}
      className={className}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {[...preferred, ...extra].map((code) => (
        <option key={code} value={code}>
          {code}
        </option>
      ))}
      <option disabled>──────</option>
      {rest.map((code) => (
        <option key={code} value={code}>
          {code}
        </option>
      ))}
    </select>
  )
}
