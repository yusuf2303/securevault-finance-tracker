// Helpers for turning a bank's CSV export into transactions.

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

function pad(value) {
  return String(value).padStart(2, "0")
}

function validISO(year, month, day) {
  if (year < 100) {
    year += 2000
  }
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null
  }
  return `${year}-${pad(month)}-${pad(day)}`
}

// format: "DMY" (most Malaysian banks), "MDY" or "YMD"
export function parseDate(raw, format = "DMY") {
  const text = String(raw || "").trim().split(/[ T]\d{1,2}:\d{2}/)[0].trim()
  if (!text) {
    return null
  }

  // "08 Dec 2026", "8-Dec-26", "Dec 8, 2026"
  const named = text.toLowerCase().match(/[a-z]{3,}/)
  if (named) {
    const month = MONTHS.indexOf(named[0].slice(0, 3)) + 1
    const numbers = text.match(/\d+/g)?.map(Number) || []
    if (!month || numbers.length < 2) {
      return null
    }
    const yearIndex = numbers.findIndex((n) => n > 31)
    const year = yearIndex >= 0 ? numbers[yearIndex] : numbers[1]
    const day = numbers.find((_, index) => index !== (yearIndex >= 0 ? yearIndex : 1))
    return validISO(year, month, day)
  }

  const parts = text.split(/[/.\-\s]+/).map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return null
  }
  if (String(text.split(/[/.\-\s]+/)[0]).length === 4 || format === "YMD") {
    return validISO(parts[0], parts[1], parts[2])
  }
  if (format === "MDY") {
    return validISO(parts[2], parts[0], parts[1])
  }
  return validISO(parts[2], parts[1], parts[0])
}

// Handles "RM1,234.50", "-12.00", "(12.00)", "12.00 DR", "12.00 CR"
export function parseAmount(raw) {
  let text = String(raw ?? "").trim().toUpperCase()
  if (!text) {
    return null
  }
  let sign = 1
  if (/^\(.*\)$/.test(text)) {
    sign = -1
  }
  if (/\bDR\b|-$/.test(text)) {
    sign = -1
  }
  if (text.includes("-")) {
    sign = -1
  }
  text = text.replace(/[^0-9.]/g, "")
  if (!text) {
    return null
  }
  const value = Number(text)
  return Number.isFinite(value) ? sign * value : null
}

export function normaliseText(text) {
  return String(text || "").toLowerCase().replace(/\s+/g, " ").trim()
}

export async function sha256(text) {
  const bytes = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest("SHA-256", bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

// Guess which column is which from the header names
export function guessMapping(headers) {
  const find = (...words) =>
    headers.find((header) => words.some((word) => normaliseText(header).includes(word))) || ""

  const debit = find("debit", "withdrawal", "money out", "paid out")
  const credit = find("credit", "deposit", "money in", "paid in")

  return {
    date: find("date", "tarikh", "posted"),
    description: find("description", "details", "narrative", "merchant", "payee", "reference", "keterangan"),
    amountMode: debit && credit ? "split" : "single",
    amount: find("amount", "amaun", "value"),
    debit,
    credit,
    category: find("category"),
    dateFormat: "DMY"
  }
}
