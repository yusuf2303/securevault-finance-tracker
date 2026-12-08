const formatters = new Map()

function currencyFormatter(currency) {
  if (!formatters.has(currency)) {
    formatters.set(
      currency,
      new Intl.NumberFormat("en-MY", { style: "currency", currency })
    )
  }
  return formatters.get(currency)
}

const dateFormatter = new Intl.DateTimeFormat("en-MY", {
  day: "numeric",
  month: "short",
  year: "numeric"
})

export const categories = [
  "Food",
  "Groceries",
  "Transport",
  "Rent",
  "Tuition",
  "Bills",
  "Subscriptions",
  "Entertainment",
  "Allowance",
  "Remittance",
  "Salary",
  "Other"
]

export const TRANSACTION_COLUMNS =
  "id, name, amount, currency, fx_rate, amount_base, type, category, transaction_date, created_at, source, merchant, recurring_id"

// Currencies most international students in Malaysia deal with
export const COMMON_CURRENCIES = [
  "MYR", "USD", "SGD", "EUR", "GBP", "AUD", "CNY", "HKD", "JPY", "KRW", "IDR", "THB",
  "PHP", "VND", "INR", "PKR", "BDT", "LKR", "NPR", "AED", "SAR", "QAR", "OMR", "KWD",
  "EGP", "NGN", "KES", "GHS", "ZAR", "TRY", "IRR", "IQD", "YER", "SDG", "SOS", "KZT", "UZS"
]

export function formatMoney(value, currency = "MYR") {
  // Round to whole cents first so float sums like 0.1 + 0.2 display cleanly
  try {
    return currencyFormatter(currency).format(Math.round(value * 100) / 100)
  } catch {
    return `${currency} ${(Math.round(value * 100) / 100).toFixed(2)}`
  }
}

// Today's date in the user's own time zone, as YYYY-MM-DD for <input type="date">
export function todayISO() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${month}-${day}`
}

export function formatDate(isoDate) {
  if (!isoDate) {
    return ""
  }
  const [year, month, day] = isoDate.split("-").map(Number)
  return dateFormatter.format(new Date(year, month - 1, day))
}

// Stored amounts are always positive; expenses are shown as negative numbers.
// `amount` stays in the transaction's own currency; `base` is in the user's
// base currency and is what every total uses.
export function toDisplayTransaction(row) {
  const sign = row.type === "expense" ? -1 : 1
  const base = row.amount_base ?? (row.currency === "MYR" || !row.currency ? row.amount : null)
  return {
    ...row,
    currency: row.currency || "MYR",
    amount: sign * Number(row.amount),
    base: base === null ? null : sign * Number(base)
  }
}

export function monthKey(isoDate) {
  return isoDate.slice(0, 7)
}

export function shiftMonth(month, delta) {
  const [year, m] = month.split("-").map(Number)
  const date = new Date(Date.UTC(year, m - 1 + delta, 1))
  return date.toISOString().slice(0, 7)
}

export function formatMonth(month) {
  const [year, m] = month.split("-").map(Number)
  return new Intl.DateTimeFormat("en-MY", { month: "long", year: "numeric" }).format(
    new Date(year, m - 1, 1)
  )
}

// Newest transaction date first, then most recently created
export function compareTransactions(a, b) {
  if (a.transaction_date !== b.transaction_date) {
    return a.transaction_date < b.transaction_date ? 1 : -1
  }
  return a.created_at < b.created_at ? 1 : -1
}

// A rough first guess at a category from a description or merchant name.
const CATEGORY_KEYWORDS = [
  ["Rent", ["rent", "landlord", "sewa", "hostel", "residence"]],
  ["Tuition", ["tuition", "university", "universiti", "college", "semester", "course fee"]],
  ["Groceries", ["grocer", "mydin", "lotus", "aeon", "jaya grocer", "99 speedmart", "giant", "tesco", "village grocer"]],
  ["Food", ["grabfood", "foodpanda", "restaurant", "cafe", "kopi", "mamak", "mcd", "kfc", "starbucks", "food"]],
  ["Transport", ["grab", "rapidkl", "lrt", "mrt", "touch n go", "tng", "petrol", "shell", "petronas", "parking"]],
  ["Subscriptions", ["netflix", "spotify", "youtube", "icloud", "apple.com", "disney", "chatgpt", "subscription"]],
  ["Bills", ["tnb", "unifi", "maxis", "digi", "celcom", "u mobile", "water", "electric", "bill"]],
  ["Allowance", ["allowance", "from home", "from mum", "from dad", "from parents", "scholarship"]],
  ["Remittance", ["wise", "western union", "remit", "instarem", "transfer home"]],
  ["Entertainment", ["cinema", "gsc", "tgv", "steam", "concert"]]
]

export function guessCategory(text) {
  const value = (text || "").toLowerCase()
  for (const [category, words] of CATEGORY_KEYWORDS) {
    if (words.some((word) => value.includes(word))) {
      return category
    }
  }
  return "Other"
}

function addMonthsClamped(isoStart, months) {
  const [year, month, day] = isoStart.split("-").map(Number)
  const target = new Date(Date.UTC(year, month - 1 + months, 1))
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate()
  target.setUTCDate(Math.min(day, lastDay))
  return target.toISOString().slice(0, 10)
}

// Same rule as public.next_recurring_date in the database
export function nextRecurringDate(start, frequency, fromDate) {
  if (frequency === "weekly") {
    const date = new Date(`${fromDate}T00:00:00Z`)
    date.setUTCDate(date.getUTCDate() + 7)
    return date.toISOString().slice(0, 10)
  }
  const [startYear, startMonth] = start.split("-").map(Number)
  const [fromYear, fromMonth] = fromDate.split("-").map(Number)
  if (frequency === "monthly") {
    return addMonthsClamped(start, (fromYear - startYear) * 12 + fromMonth - startMonth + 1)
  }
  return addMonthsClamped(start, (fromYear - startYear + 1) * 12)
}
